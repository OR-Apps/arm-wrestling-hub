-- Public puller identities are opt-in and never expose Auth IDs or private account/eligibility data.
create function private.valid_puller_socials(value jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare r record;
begin
 if jsonb_typeof(value)<>'object' then return false;end if;
 for r in select key,v from jsonb_each(value) e(key,v) loop
  if r.key not in ('facebook','instagram','youtube','tiktok','x','twitch','threads','snapchat','linkedin','website') or jsonb_typeof(r.v)<>'string' or length(r.v#>>'{}')>500 then return false;end if;
  if r.v#>>'{}'<>'' and (r.v#>>'{}') !~ '^https://[a-zA-Z0-9.-]+(:443)?(/[^[:cntrl:]]*)?$' then return false;end if;
 end loop;
 return true;
end $$;
revoke all on function private.valid_puller_socials(jsonb) from public,anon,authenticated;
grant execute on function private.valid_puller_socials(jsonb) to app_runtime;
create table app.puller_profiles(
 user_id uuid primary key references app.users(id),
 id uuid not null unique default gen_random_uuid(),
 display_name text not null check(length(display_name) between 1 and 100),
 nickname text not null default '' check(length(nickname)<=60),
 state text not null default '' check(length(state)<=80),
 country text not null default 'US' check(country ~ '^[A-Z]{2}$'),
 bio text not null default '' check(length(bio)<=1500),
 socials jsonb not null default '{}' check(private.valid_puller_socials(socials)),
 listed boolean not null default false,
 accepts_challenges boolean not null default true,
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now()
);
alter table app.puller_profiles enable row level security;
create policy puller_self_read on app.puller_profiles for select to app_runtime using(user_id=private.actor_id() and private.active_actor());
create policy puller_self_update on app.puller_profiles for update to app_runtime using(user_id=private.actor_id() and private.active_actor()) with check(user_id=private.actor_id() and private.active_actor());
grant select on app.puller_profiles to app_runtime;
grant update(display_name,nickname,state,country,bio,socials,listed,accepts_challenges,revision,updated_at) on app.puller_profiles to app_runtime;

-- Metadata supplies display preferences only, never roles, ownership, sample claims or other authority.
create function private.seed_puller_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare m jsonb;
begin
 select coalesce(raw_user_meta_data->'puller_profile','{}'::jsonb) into m from auth.users where id=new.id;
 insert into app.puller_profiles(user_id,display_name,nickname,state,country,listed)
 values(new.id,new.display_name,left(coalesce(m->>'nickname',''),60),left(coalesce(m->>'state',''),80),case when m->>'country' ~ '^[A-Z]{2}$' then m->>'country' else 'US' end,coalesce(m->>'visibility'='public',false));
 return new;
end $$;
create trigger puller_profile_created after insert on app.users for each row execute function private.seed_puller_profile();
insert into app.puller_profiles(user_id,display_name) select id,display_name from app.users;

-- Bounded, re-encoded JPEGs live behind the same visibility checks; no filesystem or arbitrary remote image URLs.
create table private.puller_photos(profile_id uuid primary key references app.puller_profiles(id),jpeg bytea not null check(octet_length(jpeg) between 16 and 65536));
revoke all on private.puller_photos from public,anon,authenticated,app_runtime;
create function private.puller_public(profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.puller_profiles p join app.users u on u.id=p.user_id join auth.users a on a.id=u.id where p.id=profile and p.listed and u.status='active' and a.email_confirmed_at is not null)
$$;
create function private.puller_card(profile uuid,include_own boolean default false) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'nickname',p.nickname,'state',p.state,'country',p.country,'bio',p.bio,'socials',p.socials,'listed',p.listed,'accepts_challenges',p.accepts_challenges,'revision',p.revision,'has_photo',exists(select 1 from private.puller_photos f where f.profile_id=p.id))
 from app.puller_profiles p where p.id=profile and (private.puller_public(p.id) or (include_own and p.user_id=private.actor_id() and private.active_actor()))
$$;
create function private.puller_directory(search text,offset_value integer) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('count',(select count(*) from app.puller_profiles p where private.puller_public(p.id) and (p.display_name||' '||p.nickname||' '||p.state) ilike '%'||left(search,100)||'%'),'profiles',coalesce((select jsonb_agg(private.puller_card(s.id)) from (select p.id from app.puller_profiles p where private.puller_public(p.id) and (p.display_name||' '||p.nickname||' '||p.state) ilike '%'||left(search,100)||'%' order by p.display_name,p.id limit 24 offset greatest(0,least(offset_value,24000))) s),'[]'::jsonb))
$$;
create function private.puller_photo(profile uuid) returns bytea language sql stable security definer set search_path='' as $$
 select f.jpeg from private.puller_photos f join app.puller_profiles p on p.id=f.profile_id where p.id=profile and (private.puller_public(p.id) or (p.user_id=private.actor_id() and private.active_actor()))
$$;
create function private.save_puller_photo(bytes bytea,expected integer) returns void language plpgsql security definer set search_path='' as $$
declare p app.puller_profiles;
begin
 perform 1 from app.users where id=private.actor_id() for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into p from app.puller_profiles where user_id=private.actor_id() for update;
 if p.revision<>expected then raise exception 'stale_revision' using errcode='P0001';end if;
 if bytes is null then delete from private.puller_photos where profile_id=p.id;
 else insert into private.puller_photos(profile_id,jpeg) values(p.id,bytes) on conflict(profile_id) do update set jpeg=excluded.jpeg;end if;
 update app.puller_profiles set revision=revision+1,updated_at=now() where id=p.id;
 insert into app.audit_events(actor_id,action,reason) values(private.actor_id(),'puller.photo.updated',current_setting('app.reason',true));
end $$;

-- Tournament-only identities remain scoped to that event. Public profile links require explicit account association and consent.
create function private.participant_puller(participant uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('display_name',case when p.public_display or private.can_tournament(t.id,'tournament.read') or private.owns_participant(p.id) then p.display_name else 'Competitor' end,'tournament_id',t.id,'tournament_name',t.name,'public_event',private.public_event(t.id),'profile_id',(select x.id from app.puller_profiles x where x.user_id=p.user_id and p.public_display and private.puller_public(x.id)))
 from app.event_participants p join app.tournaments t on t.id=p.tournament_id where p.id=participant and (private.can_tournament(t.id,'tournament.read') or private.owns_participant(p.id) or (private.public_event(t.id) and p.public_display and exists(select 1 from app.registration_entries e where e.participant_id=p.id and e.status='registered')))
$$;
create function private.puller_tournaments(profile uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x order by x.starts_at desc),'[]'::jsonb) from (
 select t.id,t.name,t.starts_at,t.time_zone,t.status,
 (select jsonb_agg(jsonb_build_object('name',d.name,'arm',d.arm,'status',e.status,'place',(select s->>'place' from app.brackets b cross join lateral jsonb_array_elements(coalesce(b.graph->'standings','[]'::jsonb)) s where b.division_id=d.id and b.status='completed' and b.finalized and s->>'participantId'=p.id::text limit 1))) from app.registration_entries e join app.divisions d on d.id=e.division_id where e.participant_id=p.id and e.status='registered') divisions
 from app.puller_profiles pr join app.event_participants p on p.user_id=pr.user_id join app.tournaments t on t.id=p.tournament_id
 where pr.id=profile and private.puller_public(pr.id) and p.public_display and t.visibility='public' and private.public_event(t.id) and exists(select 1 from app.registration_entries e where e.participant_id=p.id and e.status='registered')
 order by t.starts_at desc,t.id limit 100) x
$$;

-- Challenges are requests, not results. Only the recipient accepts/declines; either party may cancel an accepted challenge.
create table app.supermatch_challenges(
 id uuid primary key default gen_random_uuid(),
 challenger_id uuid not null references app.puller_profiles(id),
 recipient_id uuid not null references app.puller_profiles(id),
 arm text not null check(arm in ('Left','Right')),
 message text not null check(length(message) between 5 and 500),
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(challenger_id<>recipient_id)
);
create unique index challenge_one_pending_pair on app.supermatch_challenges(least(challenger_id,recipient_id),greatest(challenger_id,recipient_id)) where status='pending';
create index challenges_recipient on app.supermatch_challenges(recipient_id,created_at desc);
create index challenges_challenger on app.supermatch_challenges(challenger_id,created_at desc);
alter table app.supermatch_challenges enable row level security;
create policy challenge_parties_read on app.supermatch_challenges for select to app_runtime using(private.active_actor() and exists(select 1 from app.puller_profiles p where p.user_id=private.actor_id() and p.id in (challenger_id,recipient_id)));
grant select on app.supermatch_challenges to app_runtime;
create function private.challenge_command(target uuid,command text,expected integer,arm_value text default null,message_value text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare me app.puller_profiles; other app.puller_profiles; item app.supermatch_challenges; result uuid;
begin
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into me from app.puller_profiles where user_id=private.actor_id();
 if command='request' then
  select * into other from app.puller_profiles where id=target;
  if other.id is null or other.id=me.id then raise exception 'not_found' using errcode='P0002';end if;
 else
  select * into item from app.supermatch_challenges where id=target for update;
  if item.id is null or me.id not in (item.challenger_id,item.recipient_id) then raise exception 'not_found' using errcode='P0002';end if;
  if item.revision<>expected then raise exception 'stale_revision' using errcode='P0001';end if;
  select * into other from app.puller_profiles where id=case when me.id=item.challenger_id then item.recipient_id else item.challenger_id end;
 end if;
 perform 1 from app.users where id in (me.user_id,other.user_id) order by id for share;
 perform 1 from app.puller_profiles where id in (me.id,other.id) order by id for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 if command in ('request','accept') and (not private.puller_public(me.id) or not private.puller_public(other.id) or not (select accepts_challenges from app.puller_profiles where id=other.id) or not (select accepts_challenges from app.puller_profiles where id=me.id)) then raise exception 'Profiles must be public and open to challenges.' using errcode='P0001';end if;
 if command='request' then
  if expected<>0 then raise exception 'stale_revision' using errcode='P0001';end if;
  if not private.consume_rate_limit('challenge:'||me.id::text,10,86400) then raise exception 'Daily challenge limit reached.' using errcode='P0001';end if;
  insert into app.supermatch_challenges(challenger_id,recipient_id,arm,message) values(me.id,other.id,arm_value,message_value) returning id into result;
 else
  if command in ('accept','decline') and (me.id<>item.recipient_id or item.status<>'pending') then raise exception 'permission_denied' using errcode='42501';end if;
  if command='cancel' and not(item.status='accepted' or (item.status='pending' and me.id=item.challenger_id)) then raise exception 'permission_denied' using errcode='42501';end if;
  if command not in ('accept','decline','cancel') then raise exception 'permission_denied' using errcode='42501';end if;
  update app.supermatch_challenges set status=case command when 'accept' then 'accepted' when 'decline' then 'declined' else 'cancelled' end,revision=revision+1,updated_at=now() where id=item.id;
  result:=item.id;
 end if;
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'supermatch.'||command,current_setting('app.reason',true),jsonb_build_object('challengeId',result));
 return result;
end $$;
create function private.puller_challenges(profile uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x order by x.updated_at desc),'[]'::jsonb) from (
 select c.id,c.arm,c.updated_at,c.status,private.puller_card(c.challenger_id) challenger,private.puller_card(c.recipient_id) recipient
 from app.supermatch_challenges c where profile in (c.challenger_id,c.recipient_id) and c.status='accepted' and private.puller_public(c.challenger_id) and private.puller_public(c.recipient_id) order by c.updated_at desc limit 100) x
$$;

-- Athlete affiliations require both user request and promoter approval; they confer no staff or ownership permission.
create table app.puller_affiliations(
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references app.puller_profiles(id),
 organization_id uuid not null references app.organizations(id),
 status text not null default 'pending' check(status in ('pending','approved','declined','withdrawn','revoked')),
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index affiliation_active_pair on app.puller_affiliations(profile_id,organization_id) where status in ('pending','approved');
create index affiliation_promoter on app.puller_affiliations(organization_id,status);
alter table app.puller_affiliations enable row level security;
create policy affiliation_parties_read on app.puller_affiliations for select to app_runtime using(private.active_actor() and (private.can_create_tournament(organization_id) or exists(select 1 from app.puller_profiles p where p.id=profile_id and p.user_id=private.actor_id())));
grant select on app.puller_affiliations to app_runtime;
create function private.affiliation_command(target uuid,command text,expected integer) returns uuid language plpgsql security definer set search_path='' as $$
declare me app.puller_profiles; item app.puller_affiliations; org uuid; result uuid;
begin
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into me from app.puller_profiles where user_id=private.actor_id();
 if command='request' then org:=target;
 else select * into item from app.puller_affiliations where id=target for update; org:=item.organization_id;
 if item.id is null then raise exception 'not_found' using errcode='P0002';end if;
 if item.revision<>expected then raise exception 'stale_revision' using errcode='P0001';end if;
 end if;
 perform 1 from app.users where id=private.actor_id() for share;
 perform 1 from app.organizations where id=org for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 if command='request' then
  if expected<>0 or not private.puller_public(me.id) or not private.promoter_public(org) or exists(select 1 from app.promoter_profiles where organization_id=org and is_sample) then raise exception 'not_found' using errcode='P0002';end if;
  insert into app.puller_affiliations(profile_id,organization_id) values(me.id,org) returning id into result;
 else
  if command='withdraw' then
   if item.profile_id<>me.id or item.status not in ('pending','approved') then raise exception 'permission_denied' using errcode='42501';end if;
  elsif command in ('approve','decline','revoke') then
   if not private.can_create_tournament(org) or (command='revoke' and item.status<>'approved') or (command<>'revoke' and item.status<>'pending') then raise exception 'permission_denied' using errcode='42501';end if;
  else raise exception 'permission_denied' using errcode='42501';end if;
  update app.puller_affiliations set status=case command when 'approve' then 'approved' when 'decline' then 'declined' when 'revoke' then 'revoked' else 'withdrawn' end,revision=revision+1,updated_at=now() where id=item.id;
  result:=item.id;
 end if;
 insert into app.audit_events(actor_id,organization_id,action,reason,details) values(private.actor_id(),org,'affiliation.'||command,current_setting('app.reason',true),jsonb_build_object('affiliationId',result));
 return result;
end $$;
create function private.puller_promoters(profile uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',o.name,'slug',pp.slug)),'[]'::jsonb) from app.puller_affiliations a join app.organizations o on o.id=a.organization_id join app.promoter_profiles pp on pp.organization_id=o.id where a.profile_id=profile and a.status='approved' and private.puller_public(profile) and private.promoter_public(o.id)
$$;
create function private.promoter_pullers(org uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(private.puller_card(x.profile_id)),'[]'::jsonb) from (select a.profile_id from app.puller_affiliations a where a.organization_id=org and a.status='approved' and private.promoter_public(org) and private.puller_public(a.profile_id) order by a.created_at limit 100) x
$$;
create function private.affiliation_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
 select a.id,a.profile_id,a.organization_id,a.status,a.revision,o.name,pp.slug,p.display_name puller_name,private.can_create_tournament(o.id) can_manage,(p.user_id=private.actor_id()) own
 from app.puller_affiliations a join app.puller_profiles p on p.id=a.profile_id join app.organizations o on o.id=a.organization_id join app.promoter_profiles pp on pp.organization_id=o.id
 where private.active_actor() and (p.user_id=private.actor_id() or private.can_create_tournament(o.id)) order by a.created_at desc limit 200) x
$$;
revoke all on function private.affiliation_feed() from public,anon,authenticated;
grant execute on function private.affiliation_feed() to app_runtime;

-- Approved promoter owners receive an editable draft profile; no public publication or new role is inferred.
create function private.seed_owner_promoter_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role='owner' and new.status='active' then insert into app.promoter_profiles(organization_id,slug) values(new.organization_id,'promoter-'||new.organization_id::text) on conflict(organization_id) do nothing;end if;
 return new;
end $$;
create trigger promoter_owner_profile after insert or update of role,status on app.organization_memberships for each row execute function private.seed_owner_promoter_profile();
insert into app.promoter_profiles(organization_id,slug) select distinct organization_id,'promoter-'||organization_id::text from app.organization_memberships where role='owner' and status='active' on conflict(organization_id) do nothing;

-- Restrict all privileged projection/command functions to the trusted server role; browser roles retain no direct grants.
revoke all on function private.seed_puller_profile(),private.puller_public(uuid),private.puller_card(uuid,boolean),private.puller_directory(text,integer),private.puller_photo(uuid),private.save_puller_photo(bytea,integer),private.participant_puller(uuid),private.puller_tournaments(uuid),private.challenge_command(uuid,text,integer,text,text),private.puller_challenges(uuid),private.affiliation_command(uuid,text,integer),private.puller_promoters(uuid),private.promoter_pullers(uuid),private.seed_owner_promoter_profile() from public,anon,authenticated;
grant execute on function private.puller_public(uuid),private.puller_card(uuid,boolean),private.puller_directory(text,integer),private.puller_photo(uuid),private.save_puller_photo(bytea,integer),private.participant_puller(uuid),private.puller_tournaments(uuid),private.challenge_command(uuid,text,integer,text,text),private.puller_challenges(uuid),private.affiliation_command(uuid,text,integer),private.puller_promoters(uuid),private.promoter_pullers(uuid) to app_runtime;
