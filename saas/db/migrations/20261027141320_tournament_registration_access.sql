-- Event-scoped operations live outside the browser Data API and use the restricted web role.
create table private.role_permissions(role text not null, permission text not null, primary key(role,permission));
insert into private.role_permissions select role,permission from unnest(array['owner','admin','director']) role cross join unnest(array['tournament.read','tournament.configure','tournament.staff','registration.manage','registration.share','bracket.manage','match.record','match.correct','table.manage','results.publish','tournament.export']) permission;
insert into private.role_permissions values ('scorekeeper','tournament.read'),('scorekeeper','match.record');

create table app.tournaments (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references app.organizations(id),
 name text not null check(length(name) between 2 and 150), description text not null default '' check(length(description)<=4000),
 venue text not null default '' check(length(venue)<=300), starts_at timestamptz not null, ends_at timestamptz,
 time_zone text not null, registration_closes_at timestamptz,
 visibility text not null default 'public' check(visibility in ('public','unlisted','private')),
 status text not null default 'draft' check(status in ('draft','published','registration_open','registration_closed','check_in','running','completed','archived','cancelled','postponed')),
 published_at timestamptz, table_count integer not null default 4 check(table_count between 1 and 20),
 auto_assign boolean not null default true, waiver_text text not null default '' check(length(waiver_text)<=4000),
 waiver_version integer not null default 1, revision integer not null default 1,
 created_by uuid not null references app.users(id), created_at timestamptz not null default now(),
 unique(organization_id,id), check(ends_at is null or ends_at>=starts_at)
);
create index tournaments_promoter on app.tournaments(organization_id,starts_at);
create index tournaments_discovery on app.tournaments(starts_at,id) where visibility='public' and published_at is not null;
create table app.tournament_staff (
 organization_id uuid not null, tournament_id uuid not null, user_id uuid not null references app.users(id),
 role text not null check(role in ('director','scorekeeper')), table_number integer check(table_number between 1 and 20),
 status text not null default 'active' check(status in ('active','revoked')), primary key(tournament_id,user_id),
 foreign key(organization_id,tournament_id) references app.tournaments(organization_id,id)
);
create index tournament_staff_user on app.tournament_staff(user_id,status);
create table app.divisions (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null, tournament_id uuid not null,
 name text not null check(length(name) between 1 and 150), arm text not null check(arm in ('Right','Left')),
 category text not null default 'Open' check(category in ('Men','Women','Masters','Kids','Open','Custom')),
 skill text not null default 'Open' check(skill in ('Amateur','Pro','Open')),
 min_age integer check(min_age between 0 and 120), max_age integer check(max_age between 0 and 120),
 min_weight numeric(7,2) check(min_weight>=0), max_weight numeric(7,2) check(max_weight>0),
 weight_unit text not null default 'lb' check(weight_unit in ('lb','kg')),
 capacity integer check(capacity between 2 and 1024), active boolean not null default true,
 unique(organization_id,tournament_id,id),foreign key(organization_id,tournament_id) references app.tournaments(organization_id,id),
 check(min_age is null or max_age is null or min_age<=max_age),check(min_weight is null or max_weight is null or min_weight<max_weight)
);
create unique index divisions_name_arm on app.divisions(tournament_id,lower(name),arm) where active;
create table app.event_participants (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null,tournament_id uuid not null,
 user_id uuid references app.users(id),display_name text not null check(length(display_name) between 1 and 150),
 public_display boolean not null default false, created_by uuid not null references app.users(id),created_at timestamptz not null default now(),
 unique(organization_id,tournament_id,id),foreign key(organization_id,tournament_id) references app.tournaments(organization_id,id)
);
create unique index participant_user on app.event_participants(tournament_id,user_id) where user_id is not null;
create index participants_event on app.event_participants(tournament_id,id);
create table app.participant_private (
 organization_id uuid not null,tournament_id uuid not null,participant_id uuid not null primary key,
 birth_date date,weight numeric(7,2) check(weight>0),weight_unit text not null default 'lb' check(weight_unit in ('lb','kg')),
 category text not null default 'Open' check(category in ('Men','Women','Open')),guardian_name text not null default '' check(length(guardian_name)<=150),
 guardian_confirmed boolean not null default false,waiver_version integer,waiver_accepted_at timestamptz,
 foreign key(organization_id,tournament_id,participant_id) references app.event_participants(organization_id,tournament_id,id)
);
create table app.registration_entries (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null,tournament_id uuid not null,
 participant_id uuid not null,division_id uuid not null,status text not null default 'registered' check(status in ('registered','waitlisted','cancelled')),
 checked_in boolean not null default false,weighed_in boolean not null default false,created_at timestamptz not null default now(),
 unique(division_id,participant_id),foreign key(organization_id,tournament_id,participant_id) references app.event_participants(organization_id,tournament_id,id),
 foreign key(organization_id,tournament_id,division_id) references app.divisions(organization_id,tournament_id,id)
);
create index entries_participant on app.registration_entries(participant_id,status);
create index entries_event on app.registration_entries(tournament_id,division_id,status);
create table app.brackets (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null,tournament_id uuid not null,division_id uuid not null,
 version integer not null,engine_version text not null default 'fixed-de-1',ruleset_version text not null default 'legacy-compatible-1',
 status text not null check(status in ('running','completed','cancelled','superseded')),draw jsonb not null,graph jsonb not null,
 finalized boolean not null default false, created_at timestamptz not null default now(),
 unique(organization_id,tournament_id,id),unique(division_id,version),foreign key(organization_id,tournament_id,division_id) references app.divisions(organization_id,tournament_id,id)
);
create unique index bracket_current on app.brackets(division_id) where status in ('running','completed');
create index brackets_event on app.brackets(tournament_id,id);
create table app.table_assignments (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null,tournament_id uuid not null,bracket_id uuid not null,node_key text not null,
 table_number integer check(table_number between 1 and 20),state text not null default 'called' check(state in ('called','in_progress','held')),
 p1 uuid not null,p2 uuid not null,assigned_at timestamptz not null default now(),
 unique(organization_id,tournament_id,id),unique(tournament_id,table_number),unique(bracket_id,node_key),check(p1<>p2),
 foreign key(organization_id,tournament_id,bracket_id) references app.brackets(organization_id,tournament_id,id),
 foreign key(organization_id,tournament_id,p1) references app.event_participants(organization_id,tournament_id,id),
 foreign key(organization_id,tournament_id,p2) references app.event_participants(organization_id,tournament_id,id)
);
create table app.participant_reservations (
 organization_id uuid not null,tournament_id uuid not null,participant_id uuid not null,assignment_id uuid not null,
 primary key(tournament_id,participant_id),foreign key(organization_id,tournament_id,assignment_id) references app.table_assignments(organization_id,tournament_id,id) on delete cascade,
 foreign key(organization_id,tournament_id,participant_id) references app.event_participants(organization_id,tournament_id,id)
);
create index reservations_assignment on app.participant_reservations(assignment_id);
create table app.competition_events (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null,tournament_id uuid not null,bracket_id uuid,
 revision integer not null,action text not null,payload jsonb not null default '{}',created_at timestamptz not null default now(),
 foreign key(organization_id,tournament_id) references app.tournaments(organization_id,id),
 foreign key(organization_id,tournament_id,bracket_id) references app.brackets(organization_id,tournament_id,id)
);
create index competition_events_event on app.competition_events(tournament_id,created_at desc);
create table app.legacy_archives (
 organization_id uuid not null,tournament_id uuid primary key,snapshot jsonb not null,source_hash text not null,
 foreign key(organization_id,tournament_id) references app.tournaments(organization_id,id)
);
create table private.command_receipts (
 actor_id uuid not null references app.users(id),request_id uuid not null,body_hash text not null,result jsonb not null,
 created_at timestamptz not null default now(),primary key(actor_id,request_id)
);

-- Support grants use hashed random cookies, bind to an actual Auth session, and never issue target Auth tokens.
create table private.support_sessions (
 id uuid primary key default gen_random_uuid(),token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 administrator_id uuid not null references app.users(id),subject_id uuid not null references app.users(id),auth_session_id uuid not null,
 reason text not null check(length(reason) between 8 and 500),created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '15 minutes',ended_at timestamptz,check(administrator_id<>subject_id)
);
create index support_session_expiry on private.support_sessions(administrator_id,expires_at) where ended_at is null;
alter table app.audit_events add column real_actor_id uuid references app.users(id), add column support_session_id uuid references private.support_sessions(id), add column tournament_id uuid references app.tournaments(id),add column details jsonb not null default '{}';
create index audit_tournament on app.audit_events(tournament_id,created_at desc);
create function private.support_valid() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.support_sessions s join app.users a on a.id=s.administrator_id join app.users u on u.id=s.subject_id
 join auth.sessions live on live.id=s.auth_session_id and live.user_id=a.id
 where s.id=nullif(current_setting('app.support_id',true),'')::uuid and s.administrator_id=nullif(current_setting('app.real_actor_id',true),'')::uuid
 and s.subject_id=private.actor_id() and s.auth_session_id=nullif(current_setting('app.auth_session_id',true),'')::uuid
 and s.ended_at is null and s.expires_at>now() and a.status='active' and a.is_platform_admin and u.status='active' and not u.is_platform_admin)
$$;
create or replace function private.active_actor() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.users where id=private.actor_id() and status='active') and
 (nullif(current_setting('app.real_actor_id',true),'') is null or private.support_valid())
$$;
create function private.audit_attribution() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if nullif(current_setting('app.real_actor_id',true),'') is not null and not private.support_valid() then raise exception 'permission_denied' using errcode='42501';end if;
 new.real_actor_id=coalesce(nullif(current_setting('app.real_actor_id',true),'')::uuid,new.actor_id);
 new.support_session_id=nullif(current_setting('app.support_id',true),'')::uuid;
 return new;
end $$;
create trigger audit_real_actor before insert on app.audit_events for each row execute function private.audit_attribution();
create function private.can_create_tournament(org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and (private.elevated() or exists(select 1 from app.organization_memberships m join app.organizations o on o.id=m.organization_id where m.organization_id=org and m.user_id=private.actor_id() and m.status='active' and m.role in ('owner','admin') and o.status='active'))
$$;
create function private.can_tournament(event uuid,capability text,table_no integer default null) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and
 (private.elevated() or (o.status='active' and (exists(select 1 from app.organization_memberships m join private.role_permissions p on p.role=m.role and p.permission=capability where m.organization_id=o.id and m.user_id=private.actor_id() and m.status='active' and m.role in ('owner','admin')) or
 exists(select 1 from app.tournament_staff s join private.role_permissions p on p.role=s.role and p.permission=capability where s.tournament_id=t.id and s.user_id=private.actor_id() and s.status='active' and (s.role<>'scorekeeper' or capability='tournament.read' or s.table_number is null or s.table_number=table_no))))))
$$;
create function private.public_event(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and t.visibility<>'private' and t.published_at is not null and t.status<>'draft' and o.status='active')
$$;
create function private.owns_participant(person uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from app.event_participants where id=person and user_id=private.actor_id())
$$;

-- RLS rejects foreign resource IDs even when a server query accidentally omits a tenant predicate.
alter table app.tournaments enable row level security;
create policy tournaments_read on app.tournaments for select to app_runtime using(private.can_tournament(id,'tournament.read') or private.public_event(id));
create policy tournaments_create on app.tournaments for insert to app_runtime with check(created_by=private.actor_id() and private.can_create_tournament(organization_id));
create policy tournaments_update on app.tournaments for update to app_runtime using(private.can_tournament(id,'tournament.configure')) with check(private.can_tournament(id,'tournament.configure'));
alter table app.tournament_staff enable row level security;
create policy staff_read on app.tournament_staff for select to app_runtime using(private.can_tournament(tournament_id,'tournament.staff') or user_id=private.actor_id());
create policy staff_write on app.tournament_staff for all to app_runtime using(private.can_tournament(tournament_id,'tournament.staff')) with check(private.can_tournament(tournament_id,'tournament.staff'));
alter table app.divisions enable row level security;
create policy divisions_read on app.divisions for select to app_runtime using(private.can_tournament(tournament_id,'tournament.read') or private.public_event(tournament_id));
create policy divisions_write on app.divisions for all to app_runtime using(private.can_tournament(tournament_id,'tournament.configure')) with check(private.can_tournament(tournament_id,'tournament.configure'));
alter table app.event_participants enable row level security;
create policy participants_read on app.event_participants for select to app_runtime using(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(id));
create policy participants_write on app.event_participants for all to app_runtime using(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(id)) with check(private.can_tournament(tournament_id,'registration.manage') or (private.active_actor() and user_id=private.actor_id() and created_by=private.actor_id() and private.public_event(tournament_id)));
alter table app.participant_private enable row level security;
create policy participant_private_access on app.participant_private for all to app_runtime using(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(participant_id)) with check(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(participant_id));
alter table app.registration_entries enable row level security;
create policy entries_access on app.registration_entries for all to app_runtime using(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(participant_id)) with check(private.can_tournament(tournament_id,'registration.manage') or private.owns_participant(participant_id));
alter table app.brackets enable row level security;
create policy brackets_read on app.brackets for select to app_runtime using(private.can_tournament(tournament_id,'tournament.read'));
create policy brackets_write on app.brackets for all to app_runtime using(private.can_tournament(tournament_id,'bracket.manage') or private.can_tournament(tournament_id,'match.record')) with check(private.can_tournament(tournament_id,'bracket.manage') or private.can_tournament(tournament_id,'match.record'));
alter table app.table_assignments enable row level security;
create policy calls_read on app.table_assignments for select to app_runtime using(private.can_tournament(tournament_id,'tournament.read'));
create policy calls_write on app.table_assignments for all to app_runtime using(private.can_tournament(tournament_id,'table.manage') or private.can_tournament(tournament_id,'match.record',table_number)) with check(private.can_tournament(tournament_id,'table.manage') or private.can_tournament(tournament_id,'match.record',table_number));
alter table app.participant_reservations enable row level security;
create policy reservations_access on app.participant_reservations for all to app_runtime using(private.can_tournament(tournament_id,'tournament.read')) with check(private.can_tournament(tournament_id,'table.manage') or private.can_tournament(tournament_id,'match.record'));
alter table app.competition_events enable row level security;
create policy events_read on app.competition_events for select to app_runtime using(private.can_tournament(tournament_id,'tournament.read'));
create policy events_append on app.competition_events for insert to app_runtime with check(private.can_tournament(tournament_id,'tournament.read'));
alter table app.legacy_archives enable row level security;
create policy legacy_read on app.legacy_archives for select to app_runtime using(private.can_tournament(tournament_id,'tournament.read'));
grant select,insert,update on app.tournaments to app_runtime;
grant select,insert,update,delete on app.divisions,app.event_participants,app.participant_private,app.registration_entries,app.brackets,app.table_assignments,app.participant_reservations,app.tournament_staff to app_runtime;
grant select,insert on app.competition_events to app_runtime;
grant select on app.legacy_archives to app_runtime;

-- Immutable ownership cannot be changed by event edits or an incorrectly scoped update.
create function private.immutable_event_owner() returns trigger language plpgsql set search_path='' as $$
begin
 if new.organization_id<>old.organization_id then raise exception 'immutable_owner' using errcode='23514';end if;
 return new;
end $$;
create trigger event_owner_immutable before update on app.tournaments for each row execute function private.immutable_event_owner();

-- Bounded operator helpers expose only explicit actions, never arbitrary Auth tables or credentials.
create function private.directory(search text,offset_rows integer) returns table(id uuid,display_name text,email text,status text,is_platform_admin boolean) language plpgsql security definer set search_path='' as $$
begin
 if not private.elevated() or not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 insert into app.audit_events(actor_id,action,reason) values(private.actor_id(),'platform.users.read',current_setting('app.reason',true));
 return query select u.id,u.display_name,a.email::text,u.status,u.is_platform_admin from app.users u join auth.users a on a.id=u.id
 where (u.display_name ilike '%'||left(search,100)||'%' or a.email ilike '%'||left(search,100)||'%') order by u.created_at,u.id limit 50 offset greatest(0,least(offset_rows,100000));
end $$;
create function private.manage_user(subject uuid,new_name text,new_status text,administrator boolean) returns void language plpgsql security definer set search_path='' as $$
declare target app.users;
begin
 perform pg_advisory_xact_lock(hashtext('platform-administrator-management'));
 if not private.elevated() or not private.active_actor() or nullif(current_setting('app.support_id',true),'') is not null then raise exception 'permission_denied' using errcode='42501';end if;
 select * into target from app.users where id=subject for update;
 if not found then raise exception 'not_found' using errcode='P0002';end if;
 if new_status not in ('active','deactivated') or length(new_name) not between 1 and 100 then raise exception 'invalid_user' using errcode='23514';end if;
 if target.is_platform_admin and target.status='active' and (not administrator or new_status<>'active') and (select count(*) from app.users where is_platform_admin and status='active')<=1 then raise exception 'last_administrator' using errcode='23514';end if;
 if new_status='deactivated' and exists(select 1 from app.organization_memberships m where m.user_id=subject and m.role='owner' and m.status='active' and not exists(select 1 from app.organization_memberships other join app.users u on u.id=other.user_id where other.organization_id=m.organization_id and other.user_id<>subject and other.role='owner' and other.status='active' and u.status='active')) then raise exception 'transfer_ownership_first' using errcode='23514';end if;
 update app.users set display_name=new_name,status=new_status,is_platform_admin=administrator where id=subject;
 update private.support_sessions set ended_at=now() where ended_at is null and (administrator_id=subject or subject_id=subject);
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'platform.user.updated',current_setting('app.reason',true),jsonb_build_object('subject',subject,'status',new_status,'platformAdmin',administrator));
end $$;
revoke update(status) on app.users from app_runtime;
create function private.manage_membership(org uuid,subject uuid,new_role text,new_status text) returns void language plpgsql security definer set search_path='' as $$
declare own boolean; existing_owner boolean;
begin
 perform 1 from app.organizations where id=org for update;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select exists(select 1 from app.organization_memberships where organization_id=org and user_id=private.actor_id() and role='owner' and status='active') into own;
 select exists(select 1 from app.organization_memberships where organization_id=org and user_id=subject and role='owner' and status='active') into existing_owner;
 if not private.elevated() and (not private.can_create_tournament(org) or ((new_role='owner' or existing_owner) and not own)) then raise exception 'permission_denied' using errcode='42501';end if;
 if new_role not in ('owner','admin','director','scorekeeper') or new_status not in ('active','revoked') or not exists(select 1 from app.users where id=subject and status='active') then raise exception 'invalid_membership' using errcode='23514';end if;
 if existing_owner and (new_role<>'owner' or new_status<>'active') and not exists(select 1 from app.organization_memberships m join app.users u on u.id=m.user_id where m.organization_id=org and m.user_id<>subject and m.role='owner' and m.status='active' and u.status='active') then raise exception 'last_owner' using errcode='23514';end if;
 insert into app.organization_memberships(organization_id,user_id,role,status) values(org,subject,new_role,new_status) on conflict(organization_id,user_id) do update set role=excluded.role,status=excluded.status;
 insert into app.audit_events(actor_id,organization_id,action,reason,details) values(private.actor_id(),org,'promoter.membership.updated',current_setting('app.reason',true),jsonb_build_object('subject',subject,'role',new_role,'status',new_status));
end $$;
create function private.find_user(org uuid,exact_email text) returns table(id uuid,display_name text) language plpgsql security definer set search_path='' as $$
begin
 if not private.can_create_tournament(org) then raise exception 'permission_denied' using errcode='42501';end if;
 return query select u.id,u.display_name from app.users u join auth.users a on a.id=u.id where lower(a.email)=lower(exact_email) and u.status='active';
end $$;
create function private.start_support(subject uuid,auth_session uuid,hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare grant_id uuid;
begin
 if not private.elevated() or not private.active_actor() or nullif(current_setting('app.support_id',true),'') is not null or subject=private.actor_id()
 or not exists(select 1 from app.users where id=subject and status='active' and not is_platform_admin)
 or not exists(select 1 from auth.sessions where id=auth_session and user_id=private.actor_id()) then raise exception 'permission_denied' using errcode='42501';end if;
 update private.support_sessions set ended_at=now() where administrator_id=private.actor_id() and auth_session_id=auth_session and ended_at is null;
 insert into private.support_sessions(administrator_id,subject_id,auth_session_id,token_hash,reason) values(private.actor_id(),subject,auth_session,hash,current_setting('app.reason',true)) returning id into grant_id;
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'support.started',current_setting('app.reason',true),jsonb_build_object('subject',subject,'session',grant_id));
 return grant_id;
end $$;
create function private.resolve_support(hash text,auth_session uuid) returns table(id uuid,display_name text,email text,status text,is_platform_admin boolean,support_id uuid,expires_at timestamptz,reason text) language sql security definer set search_path='' as $$
 select u.id,u.display_name,a.email::text,u.status,u.is_platform_admin,s.id,s.expires_at,s.reason from private.support_sessions s join app.users u on u.id=s.subject_id join auth.users a on a.id=u.id join app.users real_actor on real_actor.id=s.administrator_id join auth.sessions live on live.id=s.auth_session_id and live.user_id=s.administrator_id
 where s.token_hash=hash and s.administrator_id=private.actor_id() and s.auth_session_id=auth_session and s.ended_at is null and s.expires_at>now() and u.status='active' and not u.is_platform_admin and real_actor.status='active' and real_actor.is_platform_admin
$$;
create function private.end_support(hash text,auth_session uuid) returns void language plpgsql security definer set search_path='' as $$
declare item private.support_sessions;
begin
 select * into item from private.support_sessions where token_hash=hash and administrator_id=private.actor_id() and auth_session_id=auth_session for update;
 if found and item.ended_at is null then
  update private.support_sessions set ended_at=now() where id=item.id;
  insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'support.ended',item.reason,jsonb_build_object('subject',item.subject_id,'session',item.id));
 end if;
end $$;
create function private.receipt_read(request uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('hash',body_hash,'result',result) from private.command_receipts where actor_id=private.actor_id() and request_id=request and private.active_actor()
$$;
create function private.receipt_write(request uuid,hash text,response jsonb) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 insert into private.command_receipts(actor_id,request_id,body_hash,result) values(private.actor_id(),request,hash,response);
end $$;

-- Public output is a whitelist: no account IDs, email, phone, birth dates, private measurements or support state.
create function private.public_snapshot(event uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when private.public_event(t.id) then jsonb_build_object(
 'tournament',jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'venue',t.venue,'starts_at',t.starts_at,'ends_at',t.ends_at,'time_zone',t.time_zone,'status',t.status,'revision',t.revision,'registration_closes_at',t.registration_closes_at,'waiver_text',t.waiver_text,'waiver_version',t.waiver_version,'table_count',t.table_count,'promoter',o.name),
 'divisions',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'arm',d.arm,'category',d.category,'skill',d.skill,'min_age',d.min_age,'max_age',d.max_age,'min_weight',d.min_weight,'max_weight',d.max_weight,'weight_unit',d.weight_unit,'capacity',d.capacity,'registered',(select count(*) from app.registration_entries e where e.division_id=d.id and e.status='registered'))) from app.divisions d where d.tournament_id=t.id and d.active),'[]'),
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',case when p.public_display then p.display_name else 'Competitor' end)) from app.event_participants p where p.tournament_id=t.id),'[]'),
 'brackets',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'division_id',b.division_id,'version',b.version,'status',b.status,'graph',b.graph,'finalized',b.finalized)) from app.brackets b where b.tournament_id=t.id and b.status in ('running','completed')),'[]'),
 'tables',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'bracket_id',c.bracket_id,'node_key',c.node_key,'table_number',c.table_number,'state',c.state,'p1',c.p1,'p2',c.p2)) from app.table_assignments c where c.tournament_id=t.id and c.table_number is not null),'[]'),
 'events',coalesce((select jsonb_agg(x) from(select id,action,payload,revision,created_at from app.competition_events where tournament_id=t.id order by created_at desc limit 20)x),'[]'),
 'legacy', (select snapshot from app.legacy_archives where tournament_id=t.id)) else null end from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event
$$;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.can_create_tournament(uuid),private.can_tournament(uuid,text,integer),private.public_event(uuid),private.owns_participant(uuid),private.support_valid(),private.directory(text,integer),private.manage_user(uuid,text,text,boolean),private.manage_membership(uuid,uuid,text,text),private.find_user(uuid,text),private.start_support(uuid,uuid,text),private.resolve_support(text,uuid),private.end_support(text,uuid),private.receipt_read(uuid),private.receipt_write(uuid,text,jsonb),private.public_snapshot(uuid) to app_runtime;

-- Aggregate locks serialize registrations, scores, revisions and table reservations for one event only.
create function private.lock_event(event uuid) returns app.tournaments language plpgsql security definer set search_path='' as $$
declare item app.tournaments;
begin
 perform 1 from app.users where id in (private.actor_id(),nullif(current_setting('app.real_actor_id',true),'')::uuid) order by id for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into item from app.tournaments where id=event for update;
 if not found or not(private.can_tournament(event,'tournament.read') or private.public_event(event)) then raise exception 'not_found' using errcode='P0002';end if;
 perform 1 from app.organizations where id=item.organization_id for share;
 return item;
end $$;
create function private.bump_event(event uuid,expected integer) returns integer language plpgsql security definer set search_path='' as $$
declare revision_no integer;
begin
 if not private.active_actor() or not(private.can_tournament(event,'tournament.read') or private.public_event(event)) then raise exception 'permission_denied' using errcode='42501';end if;
 update app.tournaments set revision=revision+1 where id=event and revision=expected returning revision into revision_no;
 if revision_no is null then raise exception 'stale_revision' using errcode='P0001';end if;
 return revision_no;
end $$;
create function private.rebalance_tables(event uuid) returns void language plpgsql security definer set search_path='' as $$
declare item app.tournaments; candidate record; free_table integer; assignment uuid; first_person uuid;second_person uuid;
begin
 if not private.can_tournament(event,'tournament.read') then raise exception 'permission_denied' using errcode='42501';end if;
 select * into item from app.tournaments where id=event for update;
 delete from app.table_assignments c where c.tournament_id=event and not exists(select 1 from app.brackets b,jsonb_array_elements(b.graph->'nodes') n where b.id=c.bracket_id and b.status='running' and n->>'id'=c.node_key and n->>'state'='ready' and n->>'p1'=c.p1::text and n->>'p2'=c.p2::text);
 if not item.auto_assign or item.status in ('cancelled','postponed','completed','archived') then return;end if;
 for candidate in select b.id bracket_id,n.node from app.brackets b join app.divisions d on d.id=b.division_id cross join lateral jsonb_array_elements(b.graph->'nodes') with ordinality n(node,ordering)
 where b.tournament_id=event and b.status='running' and n.node->>'state'='ready' and not exists(select 1 from app.table_assignments c where c.bracket_id=b.id and c.node_key=n.node->>'id') order by d.id,n.ordering
 loop
  select number into free_table from generate_series(1,item.table_count) number where not exists(select 1 from app.table_assignments c where c.tournament_id=event and c.table_number=number) order by number limit 1;
  if free_table is null then exit;end if;
  first_person=(candidate.node->>'p1')::uuid;second_person=(candidate.node->>'p2')::uuid;
  if exists(select 1 from app.participant_reservations where tournament_id=event and participant_id in (first_person,second_person)) then continue;end if;
  insert into app.table_assignments(organization_id,tournament_id,bracket_id,node_key,table_number,p1,p2) values(item.organization_id,event,candidate.bracket_id,candidate.node->>'id',free_table,first_person,second_person) returning id into assignment;
  insert into app.participant_reservations values(item.organization_id,event,first_person,assignment),(item.organization_id,event,second_person,assignment);
 end loop;
end $$;
create function private.save_scored_graph(bracket uuid,match_key text,next_graph jsonb,next_status text) returns void language plpgsql security definer set search_path='' as $$
declare item app.brackets; table_no integer;previous_node jsonb;next_node jsonb;
begin
 select * into item from app.brackets where id=bracket for update;
 select table_number into table_no from app.table_assignments where bracket_id=bracket and node_key=match_key;
 if item.id is null or item.status<>'running' or item.finalized or not private.can_tournament(item.tournament_id,'match.record',table_no) then raise exception 'permission_denied' using errcode='42501';end if;
 select n into previous_node from jsonb_array_elements(item.graph->'nodes') n where n->>'id'=match_key;
 select n into next_node from jsonb_array_elements(next_graph->'nodes') n where n->>'id'=match_key;
 if previous_node->>'state'<>'ready' or next_node->>'state'<>'completed' or next_node->>'winner' not in (previous_node->>'p1',previous_node->>'p2') or next_status not in ('running','completed') then raise exception 'invalid_score' using errcode='23514';end if;
 update app.brackets set graph=next_graph,status=next_status where id=bracket;
 delete from app.table_assignments where bracket_id=bracket and node_key=match_key;
 perform private.rebalance_tables(item.tournament_id);
end $$;
-- Direct bracket graph changes remain manager-only; scorekeepers use the table-checked scoring function.
drop policy brackets_write on app.brackets;
create policy brackets_write on app.brackets for all to app_runtime using(private.can_tournament(tournament_id,'bracket.manage')) with check(private.can_tournament(tournament_id,'bracket.manage'));
revoke all on function private.lock_event(uuid),private.bump_event(uuid,integer),private.rebalance_tables(uuid),private.save_scored_graph(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function private.lock_event(uuid),private.bump_event(uuid,integer),private.rebalance_tables(uuid),private.save_scored_graph(uuid,text,jsonb,text) to app_runtime;
