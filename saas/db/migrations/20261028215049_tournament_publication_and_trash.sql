-- Recoverable deletion retains entrants, brackets, scores and audit history; only active table calls are released.
alter table app.tournaments add column deleted_at timestamptz;
create index tournaments_trash on app.tournaments(organization_id,deleted_at desc) where deleted_at is not null;
insert into private.role_permissions(role,permission) values('owner','tournament.delete'),('admin','tournament.delete');

-- Existing read/write/public/entrant gates hide trashed events consistently, including direct bookmarked URLs.
create or replace function private.can_tournament(event uuid,capability text,table_no integer default null) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and t.deleted_at is null and
 (private.elevated() or (o.status='active' and (exists(select 1 from app.organization_memberships m join private.role_permissions p on p.role=m.role and p.permission=capability where m.organization_id=o.id and m.user_id=private.actor_id() and m.status='active' and m.role in ('owner','admin')) or
 exists(select 1 from app.tournament_staff s join private.role_permissions p on p.role=s.role and p.permission=capability where s.tournament_id=t.id and s.user_id=private.actor_id() and s.status='active' and (s.role<>'scorekeeper' or capability='tournament.read' or s.table_number is null or s.table_number=table_no))))))
$$;

create or replace function private.public_event(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and t.deleted_at is null and t.visibility<>'private' and t.published_at is not null and t.status<>'draft' and o.status='active')
$$;

create or replace function private.owns_event_registration(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(
  select 1 from app.event_participants p join app.tournaments t on t.id=p.tournament_id join app.organizations o on o.id=t.organization_id join auth.users a on a.id=p.user_id
  where p.tournament_id=event and t.deleted_at is null and p.user_id=private.actor_id() and o.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())
 )
$$;

create or replace function private.owns_participant(person uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from app.event_participants p join app.tournaments t on t.id=p.tournament_id where p.id=person and p.user_id=private.actor_id() and t.deleted_at is null)
$$;

-- Trash authority is independent of event staff assignments and remains checkable when the normal event is hidden.
create function private.can_delete_tournament(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from app.tournaments t where t.id=event and private.can_create_tournament(t.organization_id))
$$;
create function private.trashed_tournaments() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
  select t.id,t.name,t.status,t.revision,t.deleted_at,t.visibility,t.published_at,o.name promoter,
   (select count(*) from app.registration_entries e where e.tournament_id=t.id and e.status<>'cancelled') entry_count,
   (select count(*) from app.brackets b where b.tournament_id=t.id) bracket_count
  from app.tournaments t join app.organizations o on o.id=t.organization_id
  where t.deleted_at is not null and private.can_delete_tournament(t.id)
  order by t.deleted_at desc,t.id limit 100
 )x
$$;

-- The caller wraps this in the normal identity-bound idempotency transaction. Recheck scope after the aggregate/owner locks.
create function private.change_tournament_trash(event uuid,expected integer,confirmation text,restore_event boolean) returns integer language plpgsql security definer set search_path='' as $$
declare item app.tournaments; next_revision integer; operation text; restored_status text;
begin
 perform 1 from app.users where id in (private.actor_id(),nullif(current_setting('app.real_actor_id',true),'')::uuid) order by id for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into item from app.tournaments where id=event for update;
 if not found or not private.can_delete_tournament(event) then raise exception 'not_found' using errcode='P0002';end if;
 perform 1 from app.organizations where id=item.organization_id for share;
 if not private.can_delete_tournament(event) then raise exception 'not_found' using errcode='P0002';end if;
 if item.revision<>expected then raise exception 'stale_revision' using errcode='P0001';end if;
 if confirmation is distinct from item.name or length(coalesce(current_setting('app.reason',true),'')) not between 8 and 500 then raise exception 'invalid_confirmation' using errcode='22023';end if;
 if restore_event then
  if item.deleted_at is null then raise exception 'not_found' using errcode='P0002';end if;
  -- Restoring never reopens registration or restarts active tables automatically.
  restored_status:=case when item.status in ('registration_open','check_in','running') then 'registration_closed' else item.status end;
  update app.tournaments set deleted_at=null,status=restored_status,revision=revision+1 where id=event returning revision into next_revision;
  operation:='tournament.restore';
 else
  if item.deleted_at is not null then raise exception 'not_found' using errcode='P0002';end if;
  delete from app.table_assignments where tournament_id=event;
  update app.tournaments set deleted_at=now(),revision=revision+1 where id=event returning revision into next_revision;
  operation:='tournament.trash';
 end if;
 insert into app.audit_events(actor_id,organization_id,tournament_id,action,reason,details)
 values(private.actor_id(),item.organization_id,event,operation,current_setting('app.reason',true),jsonb_build_object('previousStatus',item.status,'status',coalesce(restored_status,item.status)));
 insert into app.competition_events(organization_id,tournament_id,revision,action,payload)
 values(item.organization_id,event,next_revision,operation,jsonb_build_object('previousStatus',item.status,'status',coalesce(restored_status,item.status)));
 return next_revision;
end $$;
revoke all on function private.can_delete_tournament(uuid),private.trashed_tournaments(),private.change_tournament_trash(uuid,integer,text,boolean) from public,anon,authenticated;
grant execute on function private.can_delete_tournament(uuid),private.trashed_tournaments(),private.change_tournament_trash(uuid,integer,text,boolean) to app_runtime;

-- Discovery supplies explicit safe publication/deadline fields so every account can find open public tournaments.
create or replace function private.public_events() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
  select t.id,t.organization_id,t.name,t.description,t.venue,t.starts_at,t.ends_at,t.time_zone,t.status,t.revision,t.visibility,t.published_at,t.registration_closes_at,o.name promoter
  from app.tournaments t join app.organizations o on o.id=t.organization_id
  where t.visibility='public' and private.public_event(t.id)
  order by case when t.status='registration_open' and (t.registration_closes_at is null or t.registration_closes_at>now()) then 0 else 1 end,
   (coalesce(t.ends_at,t.starts_at)<now()),case when coalesce(t.ends_at,t.starts_at)>=now() then t.starts_at end asc,case when coalesce(t.ends_at,t.starts_at)<now() then t.starts_at end desc,t.id
  limit 100
 )x
$$;

-- Safe publication metadata is shared by staff, public and owned snapshots without exposing account identifiers.
create or replace function private.event_setup_projection(event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare staff boolean; published boolean; owned boolean; item app.tournaments;
begin
 staff:=private.can_tournament(event,'tournament.read');published:=private.public_event(event);owned:=private.owns_event_registration(event);
 if not (staff or published or owned) then return null;end if;
 select * into item from app.tournaments where id=event;
 if not found then return null;end if;
 return jsonb_build_object(
  'rules_text',item.rules_text,'agenda',item.agenda,'visibility',item.visibility,'published_at',item.published_at,'competitionStarted',private.competition_has_started(event),
  'divisions',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'division_name',d.division_name)) from app.divisions d
   where d.tournament_id=event and (staff or published or exists(select 1 from app.registration_entries e join app.event_participants p on p.id=e.participant_id where e.division_id=d.id and p.user_id=private.actor_id()))),'[]'::jsonb),
  -- Names and stable event-person IDs already require display consent; do not publish entry IDs, waitlists, check-in or private eligibility.
  'publicRoster',case when published then coalesce((select jsonb_agg(jsonb_build_object('participant_id',e.participant_id,'division_id',e.division_id,'status',e.status) order by e.created_at,e.id)
   from app.registration_entries e join app.event_participants p on p.id=e.participant_id where e.tournament_id=event and e.status='registered' and p.public_display),'[]'::jsonb) else '[]'::jsonb end
 );
end $$;
