-- Identity and tenant foundation: all private data lives outside exposed API schemas.
create schema if not exists app;
create schema if not exists private;
revoke all on schema app, private from public, anon, authenticated;
do $$ begin
  if not exists(select 1 from pg_roles where rolname='app_runtime') then
    create role app_runtime nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end $$;
grant usage on schema app, private to app_runtime;

create table app.users (
  id uuid primary key references auth.users(id),
  display_name text not null check(length(display_name) between 1 and 100),
  status text not null default 'active' check(status in ('active','deactivated')),
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table app.user_private_contacts (
  user_id uuid primary key references app.users(id),
  cell_number text not null check(cell_number ~ '^\+[1-9][0-9]{7,14}$'),
  updated_at timestamptz not null default now()
);
create table app.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 2 and 150),
  status text not null default 'active' check(status in ('active','suspended')),
  created_at timestamptz not null default now()
);
create table app.organization_memberships (
  organization_id uuid not null references app.organizations(id),
  user_id uuid not null references app.users(id),
  role text not null check(role in ('owner','admin','director','scorekeeper')),
  status text not null default 'active' check(status in ('active','revoked')),
  primary key(organization_id,user_id)
);
create index memberships_user on app.organization_memberships(user_id,status);
create table app.promoter_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references app.users(id),
  organization_name text not null check(length(organization_name) between 2 and 150),
  description text not null check(length(description) between 10 and 2000),
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  organization_id uuid references app.organizations(id),
  reviewed_by uuid references app.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_pending_application on app.promoter_applications(applicant_id) where status='pending';
create table app.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references app.organizations(id),
  recipient_email text not null,
  role text not null check(role in ('admin','director','scorekeeper')),
  token_hash text not null unique,
  issuer_id uuid not null references app.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create table app.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references app.users(id),
  organization_id uuid references app.organizations(id),
  action text not null,
  reason text,
  created_at timestamptz not null default now()
);
create table private.rate_limits (
  key_hash text primary key,
  hits integer not null,
  expires_at timestamptz not null
);

-- Trusted server code sets identity and the reason transaction-locally on every request.
create function private.actor_id() returns uuid language sql stable as $$
  select nullif(current_setting('app.actor_id',true),'')::uuid
$$;
create function private.active_actor() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from app.users where id=private.actor_id() and status='active')
$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from app.users where id=private.actor_id() and status='active' and is_platform_admin)
$$;
create function private.elevated() returns boolean language sql stable as $$
  select private.is_admin() and length(coalesce(current_setting('app.reason',true),'')) >= 8
$$;
create function private.can_org(org_id uuid, manage boolean default false) returns boolean language sql stable security definer set search_path='' as $$
  select private.active_actor() and (private.elevated() or exists(
    select 1 from app.organization_memberships m join app.organizations o on o.id=m.organization_id
    where m.organization_id=org_id and m.user_id=private.actor_id() and m.status='active' and o.status='active'
    and (not manage or m.role in ('owner','admin'))
  ))
$$;

-- The Auth trigger creates only non-sensitive identity fields; no role comes from user metadata.
create function private.create_auth_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into app.users(id,display_name) values(new.id,left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),'Athlete'),100));
  return new;
end $$;
create trigger auth_profile_created after insert on auth.users for each row execute function private.create_auth_profile();

-- Existing unconfirmed signup retries can never overwrite previously collected private contacts.
create function private.collect_signup_contact(subject uuid, phone text) returns void language plpgsql security definer set search_path='' as $$
begin
  if subject is distinct from private.actor_id() or not exists(select 1 from app.users where id=subject) then return; end if;
  insert into app.user_private_contacts(user_id,cell_number) values(subject,phone) on conflict do nothing;
end $$;

-- Application approval is locked, idempotent and creates organization/owner/audit atomically.
create function private.review_application(application_id uuid, approve boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare item app.promoter_applications; org uuid;
begin
  if not private.elevated() then raise exception 'permission_denied' using errcode='42501'; end if;
  select * into item from app.promoter_applications where id=application_id for update;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
  if item.status <> 'pending' then return item.organization_id; end if;
  if not exists(select 1 from app.users where id=item.applicant_id and status='active') then raise exception 'inactive_applicant' using errcode='23514'; end if;
  if approve then
    insert into app.organizations(name) values(item.organization_name) returning id into org;
    insert into app.organization_memberships(organization_id,user_id,role) values(org,item.applicant_id,'owner');
  end if;
  update app.promoter_applications set status=case when approve then 'approved' else 'rejected' end,
    organization_id=org,reviewed_by=private.actor_id(),reviewed_at=now() where id=application_id;
  insert into app.audit_events(actor_id,organization_id,action,reason) values(private.actor_id(),org,case when approve then 'application.approved' else 'application.rejected' end,current_setting('app.reason',true));
  return org;
end $$;

-- Shared counters enforce account and source rate limits across multiple app instances.
create function private.consume_rate_limit(key text, maximum integer, seconds integer) returns boolean language plpgsql security definer set search_path='' as $$
declare count integer;
begin
  if maximum not between 1 and 1000 or seconds not between 1 and 86400 then raise exception 'invalid_limit'; end if;
  insert into private.rate_limits(key_hash,hits,expires_at) values(key,1,now()+make_interval(secs=>seconds))
  on conflict(key_hash) do update set hits=case when private.rate_limits.expires_at<now() then 1 else private.rate_limits.hits+1 end,
    expires_at=case when private.rate_limits.expires_at<now() then now()+make_interval(secs=>seconds) else private.rate_limits.expires_at end returning hits into count;
  delete from private.rate_limits where expires_at<now()-interval '1 day';
  return count<=maximum;
end $$;

-- RLS protects private rows even when a repository query accidentally omits its tenant filter.
alter table app.users enable row level security;
alter table app.user_private_contacts enable row level security;
alter table app.organizations enable row level security;
alter table app.organization_memberships enable row level security;
alter table app.promoter_applications enable row level security;
alter table app.organization_invitations enable row level security;
alter table app.audit_events enable row level security;
create policy users_self on app.users for select to app_runtime using(id=private.actor_id() and private.active_actor());
create policy users_edit on app.users for update to app_runtime using(id=private.actor_id() and private.active_actor()) with check(id=private.actor_id());
create policy contacts_self on app.user_private_contacts for all to app_runtime using(user_id=private.actor_id() and private.active_actor()) with check(user_id=private.actor_id() and private.active_actor());
create policy organizations_read on app.organizations for select to app_runtime using(private.can_org(id));
create policy organizations_update on app.organizations for update to app_runtime using(private.elevated()) with check(private.elevated());
create policy memberships_read on app.organization_memberships for select to app_runtime using(private.can_org(organization_id));
create policy applications_read on app.promoter_applications for select to app_runtime using(private.active_actor() and (applicant_id=private.actor_id() or private.elevated()));
create policy applications_create on app.promoter_applications for insert to app_runtime with check(private.active_actor() and applicant_id=private.actor_id() and status='pending' and organization_id is null and reviewed_by is null);
create policy invitations_read on app.organization_invitations for select to app_runtime using(private.can_org(organization_id,true));
create policy audit_read on app.audit_events for select to app_runtime using(private.elevated() or (organization_id is not null and private.can_org(organization_id,true)));
create policy audit_insert on app.audit_events for insert to app_runtime with check(actor_id=private.actor_id() and private.active_actor());
grant select on app.users,app.user_private_contacts,app.organizations,app.organization_memberships,app.promoter_applications,app.organization_invitations,app.audit_events to app_runtime;
grant update(display_name,status) on app.users to app_runtime;
grant insert,update on app.user_private_contacts to app_runtime;
grant update(name,status) on app.organizations to app_runtime;
grant insert on app.promoter_applications,app.audit_events to app_runtime;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.actor_id(),private.active_actor(),private.is_admin(),private.elevated(),private.can_org(uuid,boolean),private.collect_signup_contact(uuid,text),private.review_application(uuid,boolean),private.consume_rate_limit(text,integer,integer) to app_runtime;
alter default privileges in schema app revoke all on tables from public,anon,authenticated;
alter default privileges in schema private revoke execute on functions from public;
