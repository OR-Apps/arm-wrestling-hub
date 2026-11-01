-- Community clubs are independent of promoter/tournament authority. Spatial indexes contain only consented public points.
create schema if not exists gis;
revoke all on schema gis from public,anon,authenticated;
create extension if not exists postgis with schema gis;
grant usage on schema gis to app_runtime;

create table app.clubs(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references app.users(id),
 name text not null check(length(name) between 2 and 120),
 description text not null default '' check(length(description)<=2000),
 city text not null check(length(city) between 1 and 100),
 region text not null default '' check(length(region)<=100),
 country text not null check(country ~ '^[A-Z]{2}$'),
 public_location gis.geography(point,4326) not null,
 location_mode text not null check(location_mode in ('exact','approximate')),
 public_address text check(length(public_address)<=500),
 practice_schedule text not null default '' check(length(practice_schedule)<=1000),
 time_zone text not null check(length(time_zone) between 1 and 100),
 socials jsonb not null default '{}' check(private.valid_puller_socials(socials)),
 welcomes_beginners boolean not null default true,
 has_table boolean not null default false,
 status text not null default 'published' check(status in ('published','draft','archived')),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(location_mode='exact' or public_address is null)
);
create index clubs_owner on app.clubs(owner_id);
create index clubs_public_distance on app.clubs using gist(public_location) where status='published';
create index clubs_public_viewport on app.clubs using gist((public_location::gis.geometry)) where status='published';

-- Private arrival details never join public map, distance, viewport or clustering projections.
create table app.club_private_venues(
 club_id uuid primary key references app.clubs(id),
 address text not null default '' check(length(address)<=500),
 location gis.geography(point,4326),
 instructions text not null default '' check(length(instructions)<=1500)
);
create table app.club_memberships(
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references app.clubs(id),
 user_id uuid not null references app.users(id),
 role text not null default 'member' check(role in ('owner','manager','member')),
 status text not null default 'pending' check(status in ('pending','active','rejected','withdrawn','removed')),
 message text not null default '' check(length(message)<=500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(club_id,user_id),
 check(role='member' or status='active')
);
create index club_memberships_user on app.club_memberships(user_id,club_id);
create index club_memberships_requests on app.club_memberships(club_id,created_at,id) where status='pending';
create unique index clubs_single_owner on app.club_memberships(club_id) where role='owner';
create table private.club_photos(
 club_id uuid primary key references app.clubs(id),
 jpeg bytea not null check(octet_length(jpeg) between 16 and 65536)
);
revoke all on private.club_photos from public,anon,authenticated,app_runtime;

-- Scalar helpers avoid recursive membership policies; explicit projections below are the only public field contract.
create function private.club_user_eligible(subject uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.puller_profiles p where p.user_id=subject and private.puller_public(p.id))
$$;
create function private.public_club(club uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.clubs c where c.id=club and c.status='published' and private.club_user_eligible(c.owner_id))
$$;
create function private.can_club(club uuid,minimum_role text default 'member') returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and private.club_user_eligible(private.actor_id()) and (private.elevated() or exists(
  select 1 from app.club_memberships m join app.clubs c on c.id=m.club_id
  where m.club_id=club and m.user_id=private.actor_id() and m.status='active'
  and (minimum_role='member' or m.role='owner' or (minimum_role='manager' and m.role='manager'))
  and (c.status='published' or m.role in ('owner','manager'))
 ))
$$;
alter table app.clubs enable row level security;
alter table app.club_private_venues enable row level security;
alter table app.club_memberships enable row level security;
alter table private.club_photos enable row level security;
create policy clubs_read on app.clubs for select to app_runtime using(private.public_club(id) or private.can_club(id,'manager'));
create policy club_venues_read on app.club_private_venues for select to app_runtime using(private.can_club(club_id));
create policy club_memberships_read on app.club_memberships for select to app_runtime using(private.active_actor() and (user_id=private.actor_id() or private.can_club(club_id,'manager')));
revoke all on app.clubs,app.club_private_venues,app.club_memberships from public,anon,authenticated,app_runtime;
grant select on app.clubs,app.club_private_venues,app.club_memberships to app_runtime;

create function private.club_card(club uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'name',c.name,'description',c.description,'city',c.city,'region',c.region,'country',c.country,
  'location',jsonb_build_object('latitude',gis.st_y(c.public_location::gis.geometry),'longitude',gis.st_x(c.public_location::gis.geometry)),
  'locationMode',c.location_mode,'address',c.public_address,'practiceSchedule',c.practice_schedule,'timeZone',c.time_zone,
  'socials',c.socials,'welcomesBeginners',c.welcomes_beginners,'hasTable',c.has_table,
  'memberCount',(select count(*) from app.club_memberships m where m.club_id=c.id and m.status='active' and private.club_user_eligible(m.user_id)),
  'hasPhoto',exists(select 1 from private.club_photos f where f.club_id=c.id))
 from app.clubs c where c.id=club and (private.public_club(c.id) or private.can_club(c.id,'manager'))
$$;

-- Read-only search deliberately never reads club_private_venues. A private venue edit cannot change public distance/order.
create function private.discover_clubs(query jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare center_point gis.geography; west_value double precision; east_value double precision; south_value double precision; north_value double precision;
 radius_value double precision; offset_value integer; result jsonb;
begin
 if query->>'kind' is distinct from 'club' or length(coalesce(query->>'text',''))>100 then raise exception 'invalid_club_search' using errcode='22023';end if;
 if query->'center' is not null and query->'center'<>'null'::jsonb then
  if (query#>>'{center,latitude}')::double precision not between -90 and 90 or (query#>>'{center,longitude}')::double precision not between -180 and 180 then raise exception 'invalid_coordinates' using errcode='22023';end if;
  center_point=gis.st_setsrid(gis.st_makepoint((query#>>'{center,longitude}')::double precision,(query#>>'{center,latitude}')::double precision),4326)::gis.geography;
 end if;
 radius_value=(query->>'radiusKm')::double precision;
 if radius_value is not null and (radius_value<=0 or radius_value>20040 or center_point is null) then raise exception 'invalid_radius' using errcode='22023';end if;
 offset_value=coalesce((query->>'offset')::integer,0);
 if offset_value not between 0 and 24000 then raise exception 'invalid_offset' using errcode='22023';end if;
 if query->'bounds' is not null and query->'bounds'<>'null'::jsonb then
  west_value=(query#>>'{bounds,west}')::double precision; east_value=(query#>>'{bounds,east}')::double precision;
  south_value=(query#>>'{bounds,south}')::double precision;north_value=(query#>>'{bounds,north}')::double precision;
  if west_value not between -180 and 180 or east_value not between -180 and 180 or south_value not between -90 and 90 or north_value not between -90 and 90 or south_value>north_value then raise exception 'invalid_bounds' using errcode='22023';end if;
 end if;
 with candidates as materialized (
  select c.*,case when center_point is null then null else gis.st_distance(c.public_location,center_point) end distance_meters
  from app.clubs c where c.status='published' and private.public_club(c.id)
  and (coalesce(query->>'text','')='' or (c.name||' '||c.city||' '||c.region||' '||c.country) ilike '%'||(query->>'text')||'%')
  and (not coalesce((query->>'beginnersOnly')::boolean,false) or c.welcomes_beginners)
  and (not coalesce((query->>'withTableOnly')::boolean,false) or c.has_table)
  and (radius_value is null or gis.st_dwithin(c.public_location,center_point,radius_value*1000))
  and (west_value is null or (
   (west_value<=east_value and gis.st_intersects(c.public_location::gis.geometry,gis.st_makeenvelope(west_value,south_value,east_value,north_value,4326)))
   or (west_value>east_value and (gis.st_intersects(c.public_location::gis.geometry,gis.st_makeenvelope(west_value,south_value,180,north_value,4326)) or gis.st_intersects(c.public_location::gis.geometry,gis.st_makeenvelope(-180,south_value,east_value,north_value,4326))))
  ))
 ), list_rows as (select * from candidates order by distance_meters nulls last,name,id limit 24 offset offset_value),
 map_rows as (select * from candidates order by distance_meters nulls last,name,id limit 1000)
 select jsonb_build_object('total',(select count(*) from candidates),'mapTruncated',(select count(*)>1000 from candidates),
  'clubs',coalesce((select jsonb_agg(private.club_card(r.id) order by r.distance_meters nulls last,r.name,r.id) from list_rows r),'[]'::jsonb),
  'features',coalesce((select jsonb_agg(jsonb_build_object('kind','club','id',r.id,'title',r.name,
   'location',jsonb_build_object('latitude',gis.st_y(r.public_location::gis.geometry),'longitude',gis.st_x(r.public_location::gis.geometry)),
   'locationLabel',r.city||case when r.region<>'' then ', '||r.region else '' end||', '||r.country,'approximate',r.location_mode='approximate',
   'memberCount',(select count(*) from app.club_memberships m where m.club_id=r.id and m.status='active' and private.club_user_eligible(m.user_id)),
   'distanceMeters',r.distance_meters,'href','/clubs/'||r.id) order by r.distance_meters nulls last,r.name,r.id) from map_rows r),'[]'::jsonb)) into result;
 return result;
end $$;

create function private.club_detail(club uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c app.clubs; can_manage boolean; can_own boolean; venue jsonb; result jsonb;
begin
 select * into c from app.clubs where id=club;
 if not found or not (private.public_club(club) or private.can_club(club,'manager')) then return null;end if;
 can_manage=private.can_club(club,'manager');can_own=private.can_club(club,'owner');
 if private.can_club(club) then
  select jsonb_build_object('address',v.address,'instructions',v.instructions,'location',case when v.location is null then null else jsonb_build_object('latitude',gis.st_y(v.location::gis.geometry),'longitude',gis.st_x(v.location::gis.geometry)) end) into venue from app.club_private_venues v where v.club_id=club;
 end if;
 select jsonb_build_object('club',private.club_card(club)||jsonb_build_object('revision',c.revision,'status',c.status),
  'membership',(select jsonb_build_object('id',m.id,'role',m.role,'status',m.status) from app.club_memberships m where m.club_id=club and m.user_id=private.actor_id() and private.active_actor()),
  'permissions',jsonb_build_object('manage',can_manage,'owner',can_own,'administer',private.active_actor() and private.elevated()),
  'privateVenue',venue,
  'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'profileId',p.id,'displayName',p.display_name,'role',m.role) order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end,p.display_name,m.id)
   from app.club_memberships m join app.puller_profiles p on p.user_id=m.user_id where m.club_id=club and m.status='active' and private.puller_public(p.id)),'[]'::jsonb),
  'requests',case when can_manage then coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'profileId',p.id,'displayName',p.display_name,'message',m.message) order by m.created_at,m.id)
   from app.club_memberships m join app.puller_profiles p on p.user_id=m.user_id where m.club_id=club and m.status='pending' and private.puller_public(p.id)),'[]'::jsonb) else '[]'::jsonb end) into result;
 return result;
end $$;

-- Every mutation shares the parent lock/revision and current actor eligibility, including concurrent join and ownership decisions.
create function private.lock_club(club uuid,expected integer) returns app.clubs language plpgsql security definer set search_path='' as $$
declare c app.clubs;
begin
 if not private.active_actor() or not private.club_user_eligible(private.actor_id()) then raise exception 'permission_denied' using errcode='42501';end if;
 perform 1 from app.users where id=private.actor_id() and status='active' for share;
 if not found then raise exception 'permission_denied' using errcode='42501';end if;
 select * into c from app.clubs where id=club for update;
 if not found or not (private.public_club(club) or private.can_club(club,'manager') or exists(select 1 from app.club_memberships m where m.club_id=club and m.user_id=private.actor_id())) then raise exception 'not_found' using errcode='P0002';end if;
 if c.revision<>expected then raise exception 'stale_revision';end if;
 return c;
end $$;
create function private.bump_club(club uuid) returns integer language plpgsql security definer set search_path='' as $$
declare value integer;
begin
 update app.clubs set revision=revision+1,updated_at=now() where id=club returning revision into value;
 return value;
end $$;

-- The write boundary validates publication consent again in SQL. Actor/owner fields are never accepted from the payload.
create function private.write_club(club uuid,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c app.clubs; target uuid=club; lat double precision; lng double precision; venue_lat double precision; venue_lng double precision;
 public_point gis.geography; venue_point gis.geography; mode_value text=body->>'locationMode'; created boolean=club is null;
begin
 if not private.active_actor() or not private.club_user_eligible(private.actor_id()) then raise exception 'permission_denied' using errcode='42501';end if;
 if created then
  if (body->>'expectedRevision')::integer<>0 then raise exception 'stale_revision';end if;
  perform 1 from app.users where id=private.actor_id() and status='active' for share;
  if not found then raise exception 'permission_denied' using errcode='42501';end if;
  if not private.consume_rate_limit(encode(sha256(convert_to('club-create:'||private.actor_id(),'UTF8')),'hex'),10,3600) then raise exception 'club_creation_limit' using errcode='23514';end if;
 else
  c=private.lock_club(club,(body->>'expectedRevision')::integer);
  if not private.can_club(club,'manager') or c.status='archived' then raise exception 'permission_denied' using errcode='42501';end if;
 end if;
 lat=(body#>>'{publicLocation,latitude}')::double precision;lng=(body#>>'{publicLocation,longitude}')::double precision;
 if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 or mode_value is null or mode_value not in ('exact','approximate') then raise exception 'invalid_club_location' using errcode='23514';end if;
 if body#>'{venue,location}' is not null and body#>'{venue,location}'<>'null'::jsonb then
  venue_lat=(body#>>'{venue,location,latitude}')::double precision;venue_lng=(body#>>'{venue,location,longitude}')::double precision;
  if venue_lat is null or venue_lng is null or venue_lat not between -90 and 90 or venue_lng not between -180 and 180 then raise exception 'invalid_club_location' using errcode='23514';end if;
  venue_point=gis.st_setsrid(gis.st_makepoint(venue_lng,venue_lat),4326)::gis.geography;
 end if;
 if mode_value='exact' and (not coalesce((body->>'confirmPublicVenue')::boolean,false) or venue_point is null or venue_lat<>lat or venue_lng<>lng) then raise exception 'confirm_public_venue' using errcode='23514';end if;
 if mode_value='approximate' then lat=floor(lat*20+0.5)/20;lng=floor(lng*20+0.5)/20;end if;
 public_point=gis.st_setsrid(gis.st_makepoint(lng,lat),4326)::gis.geography;
 if created then
  insert into app.clubs(owner_id,name,description,city,region,country,public_location,location_mode,public_address,practice_schedule,time_zone,socials,welcomes_beginners,has_table)
  values(private.actor_id(),body->>'name',body->>'description',body->>'city',body->>'region',body->>'country',public_point,mode_value,
   case when mode_value='exact' then body#>>'{venue,address}' else null end,body->>'practiceSchedule',body->>'timeZone',body->'socials',(body->>'welcomesBeginners')::boolean,(body->>'hasTable')::boolean) returning id into target;
  insert into app.club_memberships(club_id,user_id,role,status) values(target,private.actor_id(),'owner','active');
 else
  update app.clubs set name=body->>'name',description=body->>'description',city=body->>'city',region=body->>'region',country=body->>'country',public_location=public_point,location_mode=mode_value,
   public_address=case when mode_value='exact' then body#>>'{venue,address}' else null end,practice_schedule=body->>'practiceSchedule',time_zone=body->>'timeZone',socials=body->'socials',
   welcomes_beginners=(body->>'welcomesBeginners')::boolean,has_table=(body->>'hasTable')::boolean where id=target;
  perform private.bump_club(target);
 end if;
 insert into app.club_private_venues(club_id,address,location,instructions) values(target,body#>>'{venue,address}',venue_point,body#>>'{venue,instructions}')
 on conflict(club_id) do update set address=excluded.address,location=excluded.location,instructions=excluded.instructions;
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),case when created then 'club.created' else 'club.updated' end,current_setting('app.reason',true),jsonb_build_object('clubId',target));
 return jsonb_build_object('id',target,'revision',(select revision from app.clubs where id=target));
end $$;

create function private.club_membership_command(club uuid,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c app.clubs; m app.club_memberships; action_value text=body->>'action'; membership uuid; revised integer;
begin
 c=private.lock_club(club,(body->>'expectedRevision')::integer);
 if action_value='request' and not private.public_club(club) then raise exception 'club_not_open' using errcode='23514';end if;
 if action_value='request' then
  if body->'confirmPublicMembership' is distinct from 'true'::jsonb then raise exception 'confirm_public_membership' using errcode='23514';end if;
  if not private.consume_rate_limit(encode(sha256(convert_to('club-request:'||private.actor_id(),'UTF8')),'hex'),40,3600) then raise exception 'club_request_limit' using errcode='23514';end if;
  select * into m from app.club_memberships where club_id=club and user_id=private.actor_id() for update;
  if found and m.status in ('active','pending') then raise exception 'membership_exists' using errcode='23505';end if;
  insert into app.club_memberships(club_id,user_id,status,message) values(club,private.actor_id(),'pending',left(coalesce(body->>'message',''),500))
   on conflict(club_id,user_id) do update set role='member',status='pending',message=excluded.message,updated_at=now() returning id into membership;
 elsif action_value in ('withdraw','leave') then
  select * into m from app.club_memberships where club_id=club and user_id=private.actor_id() for update;
  if not found or (action_value='withdraw' and m.status<>'pending') or (action_value='leave' and m.status<>'active') then raise exception 'membership_state_conflict' using errcode='23514';end if;
  if m.role='owner' then raise exception 'last_club_owner' using errcode='23514';end if;
  update app.club_memberships set status='withdrawn',role='member',updated_at=now() where id=m.id;membership=m.id;
 else
  if not private.can_club(club,'manager') then raise exception 'permission_denied' using errcode='42501';end if;
  select * into m from app.club_memberships where id=(body->>'membershipId')::uuid and club_id=club for update;
  if not found then raise exception 'not_found' using errcode='P0002';end if;
  membership=m.id;
  if action_value in ('make-manager','make-member','transfer-owner') then
   if not private.can_club(club,'owner') or nullif(current_setting('app.support_id',true),'') is not null then raise exception 'permission_denied' using errcode='42501';end if;
   if m.status<>'active' or m.role='owner' or not private.club_user_eligible(m.user_id) then raise exception 'membership_state_conflict' using errcode='23514';end if;
   if action_value='transfer-owner' then
    update app.club_memberships set role='manager',updated_at=now() where club_id=club and role='owner';
    update app.club_memberships set role='owner',updated_at=now() where id=m.id;
    update app.clubs set owner_id=m.user_id where id=club;
   else update app.club_memberships set role=case action_value when 'make-manager' then 'manager' else 'member' end,updated_at=now() where id=m.id;end if;
  elsif action_value in ('approve','reject') then
   if m.status<>'pending' or not private.club_user_eligible(m.user_id) then raise exception 'membership_state_conflict' using errcode='23514';end if;
   update app.club_memberships set status=case action_value when 'approve' then 'active' else 'rejected' end,updated_at=now() where id=m.id;
  elsif action_value='remove' then
   if m.role='owner' then raise exception 'last_club_owner' using errcode='23514';end if;
   if m.status<>'active' or (m.role='manager' and not private.can_club(club,'owner')) then raise exception 'permission_denied' using errcode='42501';end if;
   update app.club_memberships set role='member',status='removed',updated_at=now() where id=m.id;
  else raise exception 'invalid_membership_action' using errcode='22023';end if;
 end if;
 revised=private.bump_club(club);
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'club.membership.'||action_value,current_setting('app.reason',true),jsonb_build_object('clubId',club,'membershipId',membership));
 return jsonb_build_object('revision',revised,'membershipId',membership);
end $$;

create function private.club_status_command(club uuid,body jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c app.clubs; next_status text; revised integer;
begin
 c=private.lock_club(club,(body->>'expectedRevision')::integer);
 if not private.can_club(club,'owner') then raise exception 'permission_denied' using errcode='42501';end if;
 next_status=case body->>'action' when 'publish' then 'published' when 'unpublish' then 'draft' when 'archive' then 'archived' when 'restore' then 'draft' else null end;
 if next_status is null or ((body->>'action'='restore')<>(c.status='archived')) then raise exception 'club_state_conflict' using errcode='23514';end if;
 if next_status='archived' and body->>'confirmation' is distinct from c.name then raise exception 'club_confirmation' using errcode='23514';end if;
 update app.clubs set status=next_status where id=club;revised=private.bump_club(club);
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'club.'||(body->>'action'),current_setting('app.reason',true),jsonb_build_object('clubId',club));
 return jsonb_build_object('revision',revised);
end $$;

create function private.club_photo(club uuid) returns bytea language sql stable security definer set search_path='' as $$
 select jpeg from private.club_photos where club_id=club and (private.public_club(club) or private.can_club(club,'manager'))
$$;
-- A former/pending member can still see their own status and withdraw/leave without reopening an archived club to the public.
create function private.my_clubs() returns jsonb language sql stable security definer set search_path='' as $$
 select case when private.active_actor() then coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'city',c.city,'region',c.region,'country',c.country,'status',c.status,'revision',c.revision,'role',m.role,'membershipStatus',m.status) order by c.name,c.id)
 from app.club_memberships m join app.clubs c on c.id=m.club_id where m.user_id=private.actor_id()),'[]'::jsonb) else '[]'::jsonb end
$$;
create function private.managed_clubs() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'city',c.city,'region',c.region,'country',c.country,'status',c.status,'revision',c.revision,
  'role',case when private.elevated() then 'administrator' else (select m.role from app.club_memberships m where m.club_id=c.id and m.user_id=private.actor_id()) end,
  'ownerLabel',u.display_name) order by c.updated_at desc,c.id)
 from app.clubs c join app.users u on u.id=c.owner_id where private.can_club(c.id,'manager')),'[]'::jsonb)
$$;
create function private.save_club_photo(club uuid,bytes bytea,expected integer) returns integer language plpgsql security definer set search_path='' as $$
declare c app.clubs;revised integer;
begin
 c=private.lock_club(club,expected);
 if not private.can_club(club,'manager') or c.status='archived' then raise exception 'permission_denied' using errcode='42501';end if;
 if bytes is null then delete from private.club_photos where club_id=club;
 else insert into private.club_photos(club_id,jpeg) values(club,bytes) on conflict(club_id) do update set jpeg=excluded.jpeg;end if;
 revised=private.bump_club(club);
 insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),'club.photo.updated',current_setting('app.reason',true),jsonb_build_object('clubId',club));
 return revised;
end $$;

-- Internal lock/bump/eligibility helpers are not caller capabilities; expose only reviewed projections and guarded commands.
revoke all on function private.club_user_eligible(uuid),private.public_club(uuid),private.can_club(uuid,text),private.club_card(uuid),private.discover_clubs(jsonb),private.club_detail(uuid),private.lock_club(uuid,integer),private.bump_club(uuid),private.write_club(uuid,jsonb),private.club_membership_command(uuid,jsonb),private.club_status_command(uuid,jsonb),private.club_photo(uuid),private.save_club_photo(uuid,bytea,integer),private.my_clubs(),private.managed_clubs() from public,anon,authenticated,app_runtime;
grant execute on function private.public_club(uuid),private.can_club(uuid,text),private.club_card(uuid),private.discover_clubs(jsonb),private.club_detail(uuid),private.write_club(uuid,jsonb),private.club_membership_command(uuid,jsonb),private.club_status_command(uuid,jsonb),private.club_photo(uuid),private.save_club_photo(uuid,bytea,integer),private.my_clubs(),private.managed_clubs() to app_runtime;
