-- The owner deferred follow emails. Preserve past opt-ins/history, cancel pending sends and default the feature off.
create table private.product_features(key text primary key,enabled boolean not null default false);
insert into private.product_features(key,enabled) values('follow_emails',false);
revoke all on private.product_features from public,anon,authenticated,app_runtime;
create function private.follow_emails_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from private.product_features where key='follow_emails'),false)
$$;
revoke all on function private.follow_emails_enabled() from public,anon,authenticated;
grant execute on function private.follow_emails_enabled() to app_runtime;
update private.promoter_email_deliveries set status='cancelled' where status='pending';
create or replace function private.enqueue_promoter_event(org uuid,kind_value text,source uuid,title_value text,body_value text) returns void language plpgsql security definer set search_path='' as $$
declare event_id uuid;
begin
 if not private.follow_emails_enabled() or not private.promoter_public(org) then return;end if;
 insert into private.promoter_notification_events(organization_id,kind,source_id,title,body) values(org,kind_value,source,title_value,body_value) on conflict(kind,source_id) do nothing returning id into event_id;
 if event_id is null then return;end if;
 insert into private.promoter_email_deliveries(event_id,user_id,generation)
 select event_id,f.user_id,f.generation from app.promoter_follows f join app.users u on u.id=f.user_id join auth.users a on a.id=u.id where f.organization_id=org and f.active and u.status='active' and a.email_confirmed_at is not null;
end $$;
create or replace function private.follow_promoter(org uuid,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from app.users where id=private.actor_id() for share;
 perform 1 from app.organizations where id=org for share;
 if enabled and not private.follow_emails_enabled() then raise exception 'feature_backlog' using errcode='55000';end if;
 if not private.active_actor() or (enabled and not private.promoter_public(org)) then raise exception 'permission_denied' using errcode='42501';end if;
 if not enabled and not exists(select 1 from app.promoter_follows where organization_id=org and user_id=private.actor_id()) then return;end if;
 insert into app.promoter_follows(organization_id,user_id,active) values(org,private.actor_id(),enabled)
 on conflict(organization_id,user_id) do update set active=excluded.active,generation=case when excluded.active and not app.promoter_follows.active then gen_random_uuid() else app.promoter_follows.generation end,subscribed_at=case when excluded.active and not app.promoter_follows.active then clock_timestamp() else app.promoter_follows.subscribed_at end;
 insert into app.audit_events(actor_id,organization_id,action,reason) values(private.actor_id(),org,case when enabled then 'promoter.followed' else 'promoter.unfollowed' end,current_setting('app.reason',true));
end $$;

-- Public roadmap data has a separate administrator-only editing boundary; support identities cannot manage it.
create function private.can_manage_roadmap() returns boolean language sql stable security definer set search_path='' as $$
 select private.elevated() and private.active_actor() and nullif(current_setting('app.support_id',true),'') is null
$$;
create table app.roadmap_phases(
 id uuid primary key default gen_random_uuid(),
 phase_key text not null unique check(phase_key ~ '^[a-z0-9-]{2,80}$'),
 title text not null check(length(title) between 2 and 100),
 summary text not null default '' check(length(summary)<=300),
 sort_order integer not null default 100 check(sort_order between 0 and 10000)
);
create table app.roadmap_items(
 id uuid primary key default gen_random_uuid(),
 item_key text not null unique default ('item-'||gen_random_uuid()::text) check(item_key ~ '^[a-z0-9-]{2,100}$'),
 phase_id uuid not null references app.roadmap_phases(id),
 title text not null check(length(title) between 3 and 150),
 summary text not null check(length(summary) between 5 and 1200),
 status text not null default 'planned' check(status in ('complete','in_progress','planned','backlog','future')),
 delivery text not null default 'planned' check(delivery in ('live','local','planned')),
 priority text not null default 'medium' check(priority in ('high','medium','low')),
 is_public boolean not null default true,
 sort_order integer not null default 100 check(sort_order between 0 and 10000),
 revision integer not null default 1,
 updated_at timestamptz not null default now(),
 updated_by uuid references app.users(id)
);
create index roadmap_items_phase on app.roadmap_items(phase_id,sort_order,id);
alter table app.roadmap_phases enable row level security;
alter table app.roadmap_items enable row level security;
create policy roadmap_phases_read on app.roadmap_phases for select to app_runtime using(true);
create policy roadmap_phases_insert on app.roadmap_phases for insert to app_runtime with check(private.can_manage_roadmap());
create policy roadmap_phases_update on app.roadmap_phases for update to app_runtime using(private.can_manage_roadmap()) with check(private.can_manage_roadmap());
create policy roadmap_items_read on app.roadmap_items for select to app_runtime using(is_public or private.can_manage_roadmap());
create policy roadmap_items_insert on app.roadmap_items for insert to app_runtime with check(private.can_manage_roadmap() and updated_by=private.actor_id());
create policy roadmap_items_update on app.roadmap_items for update to app_runtime using(private.can_manage_roadmap()) with check(private.can_manage_roadmap() and updated_by=private.actor_id());
grant select,insert,update on app.roadmap_phases,app.roadmap_items to app_runtime;
revoke all on function private.can_manage_roadmap() from public,anon,authenticated;
grant execute on function private.can_manage_roadmap() to app_runtime;

-- Source summaries stay separate from real Auth accounts, tournament rosters, results and ratings.
create table app.sample_events(
 id uuid primary key default gen_random_uuid(),
 source_key text not null unique check(length(source_key)<=150),
 name text not null check(length(name) between 1 and 200),
 slug text not null check(length(slug)<=250),
 event_date date,
 reported_pullers integer check(reported_pullers>=0),
 reported_matches integer check(reported_matches>=0)
);
create index sample_events_date on app.sample_events(event_date desc,id);
create table app.sample_pullers(
 id uuid primary key default gen_random_uuid(),
 source_key text not null unique check(length(source_key)<=150),
 display_name text not null check(length(display_name) between 1 and 150),
 reported_appearances integer check(reported_appearances>=0)
);
alter table app.sample_events enable row level security;
alter table app.sample_pullers enable row level security;
create policy sample_events_read on app.sample_events for select to app_runtime using(true);
create policy sample_pullers_read on app.sample_pullers for select to app_runtime using(true);
grant select on app.sample_events,app.sample_pullers to app_runtime;
