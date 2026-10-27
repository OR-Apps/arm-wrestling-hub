-- Public profile fields are separated from private account contacts and tenant membership authority.
create table app.promoter_profiles (
 organization_id uuid primary key references app.organizations(id),
 slug text not null unique check(length(slug) between 2 and 100 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 contact_name text not null default '' check(length(contact_name)<=150),
 location text not null default '' check(length(location)<=150),
 description text not null default '' check(length(description)<=2000),
 website text not null default '' check(length(website)<=1000),
 facebook text not null default '' check(length(facebook)<=1000),
 instagram text not null default '' check(length(instagram)<=1000),
 youtube text not null default '' check(length(youtube)<=1000),
 logo_path text not null default '' check(logo_path='' or logo_path ~ '^/promoter-logos/[a-z0-9-]+\.(jpg|jpeg|png|webp)$'),
 listed boolean not null default false,
 is_sample boolean not null default false,
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now()
);
create table app.promoter_follows (
 organization_id uuid not null references app.promoter_profiles(organization_id),
 user_id uuid not null references app.users(id),
 active boolean not null default true,
 generation uuid not null default gen_random_uuid(),
 subscribed_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,user_id)
);
create index promoter_follows_user on app.promoter_follows(user_id) where active;
create table app.promoter_updates (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references app.promoter_profiles(organization_id),
 kind text not null check(kind in ('event','announcement')),
 title text not null check(length(title) between 3 and 150),
 body text not null check(length(body) between 10 and 4000),
 created_by uuid not null references app.users(id),
 created_at timestamptz not null default clock_timestamp()
);
create index promoter_updates_recent on app.promoter_updates(organization_id,created_at desc,id);

-- Outbox creation shares the publishing transaction. Recipients are user IDs, never an uploaded contact list.
create table private.promoter_notification_events (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references app.promoter_profiles(organization_id),
 kind text not null check(kind in ('tournament','event','announcement')),
 source_id uuid not null,
 title text not null,
 body text not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(kind,source_id)
);
create table private.promoter_email_deliveries (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references private.promoter_notification_events(id),
 user_id uuid not null references app.users(id),
 generation uuid not null,
 status text not null default 'pending' check(status in ('pending','sent','cancelled','failed')),
 attempts integer not null default 0,
 available_at timestamptz not null default now(),
 sent_at timestamptz,
 unique(event_id,user_id)
);
create index promoter_email_pending on private.promoter_email_deliveries(available_at,id) where status='pending';
create table private.promoter_email_optouts (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 organization_id uuid not null references app.promoter_profiles(organization_id),
 user_id uuid not null references app.users(id),
 created_at timestamptz not null default now()
);
revoke all on private.promoter_notification_events,private.promoter_email_deliveries,private.promoter_email_optouts from public,anon,authenticated,app_runtime;

create function private.promoter_public(org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.promoter_profiles p join app.organizations o on o.id=p.organization_id where p.organization_id=org and p.listed and o.status='active')
$$;
create function private.promoter_directory() returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(p)||jsonb_build_object('name',o.name,'following',exists(select 1 from app.promoter_follows f where f.organization_id=o.id and f.user_id=private.actor_id() and f.active and private.active_actor()),'follower_count',(select count(*) from app.promoter_follows f join app.users u on u.id=f.user_id where f.organization_id=o.id and f.active and u.status='active'),'can_manage',private.can_create_tournament(o.id))
 from app.promoter_profiles p join app.organizations o on o.id=p.organization_id where private.promoter_public(o.id) or private.can_create_tournament(o.id) order by p.is_sample,o.name,o.id
$$;
create function private.promoter_tournaments(org uuid) returns table(id uuid,name text,starts_at timestamptz,time_zone text,venue text,status text) language sql stable security definer set search_path='' as $$
 select t.id,t.name,t.starts_at,t.time_zone,t.venue,t.status from app.tournaments t where t.organization_id=org and t.visibility='public' and private.public_event(t.id) and private.promoter_public(org) order by t.starts_at desc,t.id limit 30
$$;
create function private.follow_promoter(org uuid,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from app.users where id=private.actor_id() for share;
 perform 1 from app.organizations where id=org for share;
 if not private.active_actor() or (enabled and not private.promoter_public(org)) then raise exception 'permission_denied' using errcode='42501';end if;
 if not enabled and not exists(select 1 from app.promoter_follows where organization_id=org and user_id=private.actor_id()) then return;end if;
 insert into app.promoter_follows(organization_id,user_id,active) values(org,private.actor_id(),enabled)
 on conflict(organization_id,user_id) do update set active=excluded.active,generation=case when excluded.active and not app.promoter_follows.active then gen_random_uuid() else app.promoter_follows.generation end,subscribed_at=case when excluded.active and not app.promoter_follows.active then clock_timestamp() else app.promoter_follows.subscribed_at end;
 insert into app.audit_events(actor_id,organization_id,action,reason) values(private.actor_id(),org,case when enabled then 'promoter.followed' else 'promoter.unfollowed' end,current_setting('app.reason',true));
end $$;

-- Opt-out links display a confirmation page; GET requests and email-link scanners cannot change preferences.
create function private.unsubscribe_promoter(hash text) returns void language plpgsql security definer set search_path='' as $$
declare item private.promoter_email_optouts;
begin
 select * into item from private.promoter_email_optouts where token_hash=hash;
 if not found then return;end if;
 update app.promoter_follows set active=false where organization_id=item.organization_id and user_id=item.user_id;
 insert into app.audit_events(actor_id,organization_id,action,reason) values(item.user_id,item.organization_id,'promoter.email.unsubscribed','Confirmed private email opt-out link');
end $$;

create function private.enqueue_promoter_event(org uuid,kind_value text,source uuid,title_value text,body_value text) returns void language plpgsql security definer set search_path='' as $$
declare event_id uuid;
begin
 if not private.promoter_public(org) then return;end if;
 insert into private.promoter_notification_events(organization_id,kind,source_id,title,body) values(org,kind_value,source,title_value,body_value) on conflict(kind,source_id) do nothing returning id into event_id;
 if event_id is null then return;end if;
 insert into private.promoter_email_deliveries(event_id,user_id,generation)
 select event_id,f.user_id,f.generation from app.promoter_follows f join app.users u on u.id=f.user_id join auth.users a on a.id=u.id where f.organization_id=org and f.active and u.status='active' and a.email_confirmed_at is not null;
end $$;
create function private.promoter_update_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.enqueue_promoter_event(new.organization_id,new.kind,new.id,new.title,new.body);
 return new;
end $$;
create trigger promoter_update_email after insert on app.promoter_updates for each row execute function private.promoter_update_notification();
create function private.promoter_tournament_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.visibility='public' and new.published_at is not null and new.status in ('published','registration_open','registration_closed','check_in','running','completed') then
  perform private.enqueue_promoter_event(new.organization_id,'tournament',new.id,new.name,'A new tournament has been published. View the event for dates, classes and registration details.');
 end if;
 return new;
end $$;
create trigger promoter_tournament_email after insert or update of visibility,published_at,status on app.tournaments for each row execute function private.promoter_tournament_notification();

alter table app.promoter_profiles enable row level security;
alter table app.promoter_follows enable row level security;
alter table app.promoter_updates enable row level security;
create policy promoter_profiles_read on app.promoter_profiles for select to app_runtime using(private.promoter_public(organization_id) or private.can_create_tournament(organization_id));
create policy promoter_profiles_insert on app.promoter_profiles for insert to app_runtime with check(private.can_create_tournament(organization_id));
create policy promoter_profiles_update on app.promoter_profiles for update to app_runtime using(private.can_create_tournament(organization_id)) with check(private.can_create_tournament(organization_id));
create policy promoter_follows_read on app.promoter_follows for select to app_runtime using(user_id=private.actor_id() and private.active_actor());
create policy promoter_updates_read on app.promoter_updates for select to app_runtime using(private.promoter_public(organization_id) or private.can_create_tournament(organization_id));
create policy promoter_updates_insert on app.promoter_updates for insert to app_runtime with check(private.can_create_tournament(organization_id) and created_by=private.actor_id());
grant select,insert,update on app.promoter_profiles to app_runtime;
grant select on app.promoter_follows to app_runtime;
grant select,insert on app.promoter_updates to app_runtime;
revoke all on function private.promoter_public(uuid),private.promoter_directory(),private.promoter_tournaments(uuid),private.follow_promoter(uuid,boolean),private.unsubscribe_promoter(text),private.enqueue_promoter_event(uuid,text,uuid,text,text),private.promoter_update_notification(),private.promoter_tournament_notification() from public,anon,authenticated;
grant execute on function private.promoter_public(uuid),private.promoter_directory(),private.promoter_tournaments(uuid),private.follow_promoter(uuid,boolean),private.unsubscribe_promoter(text) to app_runtime;
