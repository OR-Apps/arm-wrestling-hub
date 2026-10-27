-- Safe projections let scorekeepers see bracket names without gaining private registration or Auth access.
alter table app.brackets add column ruleset_snapshot jsonb not null default '{}';
create function private.event_names(event uuid) returns table(id uuid,display_name text) language sql stable security definer set search_path='' as $$
 select p.id,p.display_name from app.event_participants p where p.tournament_id=event and private.can_tournament(event,'tournament.read') order by p.created_at,p.id
$$;
create function private.public_events() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]') from(select t.id,t.name,t.description,t.venue,t.starts_at,t.ends_at,t.time_zone,t.status,t.revision,o.name promoter from app.tournaments t join app.organizations o on o.id=t.organization_id where t.visibility='public' and private.public_event(t.id) order by t.starts_at desc,t.id limit 100)x
$$;
create function private.division_locked(division uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when private.can_tournament(d.tournament_id,'tournament.read') or private.public_event(d.tournament_id) then exists(select 1 from app.brackets b where b.division_id=d.id and b.status in ('running','completed')) else true end from app.divisions d where d.id=division),true)
$$;
create function private.registration_count(division uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::int from app.registration_entries e join app.divisions d on d.id=e.division_id where d.id=division and e.status='registered' and (private.public_event(d.tournament_id) or private.can_tournament(d.tournament_id,'tournament.read'))
$$;
-- FIFO promotion occurs only under the aggregate lock and never changes a generated bracket's roster.
create function private.promote_waitlist(division uuid) returns void language plpgsql security definer set search_path='' as $$
declare item app.divisions; available integer; candidate uuid;
begin
 select * into item from app.divisions where id=division;
 if not private.active_actor() or not(private.can_tournament(item.tournament_id,'registration.manage') or private.public_event(item.tournament_id)) then raise exception 'permission_denied' using errcode='42501';end if;
 perform 1 from app.tournaments where id=item.tournament_id for update;
 if private.division_locked(division) then raise exception 'roster_locked' using errcode='23514';end if;
 available=coalesce(item.capacity,1024)-private.registration_count(division);
 for candidate in select id from app.registration_entries where division_id=division and status='waitlisted' order by created_at,id limit greatest(0,available) for update loop
  update app.registration_entries set status='registered' where id=candidate;
  insert into app.audit_events(actor_id,organization_id,tournament_id,action,reason,details) values(private.actor_id(),item.organization_id,item.tournament_id,'registration.waitlist.promoted','FIFO seat available',jsonb_build_object('entryId',candidate));
 end loop;
end $$;
create function private.set_staff(event uuid,subject uuid,new_role text,table_no integer,new_status text) returns void language plpgsql security definer set search_path='' as $$
declare item app.tournaments;
begin
 select * into item from app.tournaments where id=event for update;
 if not private.can_tournament(event,'tournament.staff') then raise exception 'permission_denied' using errcode='42501';end if;
 if new_role not in ('director','scorekeeper') or new_status not in ('active','revoked') or (table_no is not null and (table_no<1 or table_no>item.table_count)) or not exists(select 1 from app.users where id=subject and status='active') then raise exception 'invalid_staff' using errcode='23514';end if;
 insert into app.tournament_staff(organization_id,tournament_id,user_id,role,table_number,status) values(item.organization_id,event,subject,new_role,table_no,new_status)
 on conflict(tournament_id,user_id) do update set role=excluded.role,table_number=excluded.table_number,status=excluded.status;
end $$;
-- A single SQL snapshot makes exports consistent and excludes eligibility/contact/Auth/support data.
create function private.export_event(event uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when private.can_tournament(t.id,'tournament.export') then jsonb_build_object('exportVersion',1,'tournament',jsonb_build_object('id',t.id,'name',t.name,'venue',t.venue,'starts_at',t.starts_at,'time_zone',t.time_zone,'status',t.status,'revision',t.revision),
 'divisions',coalesce((select jsonb_agg(to_jsonb(d)-'organization_id'-'tournament_id') from app.divisions d where d.tournament_id=t.id),'[]'),
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name)) from app.event_participants p where p.tournament_id=t.id),'[]'),
 'entries',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'participant_id',e.participant_id,'division_id',e.division_id,'status',e.status,'checked_in',e.checked_in,'weighed_in',e.weighed_in)) from app.registration_entries e where e.tournament_id=t.id),'[]'),
 'brackets',coalesce((select jsonb_agg(to_jsonb(b)-'organization_id'-'tournament_id') from app.brackets b where b.tournament_id=t.id),'[]'),
 'legacy',(select snapshot from app.legacy_archives where tournament_id=t.id)) else null end from app.tournaments t where t.id=event
$$;
revoke all on function private.event_names(uuid),private.public_events(),private.division_locked(uuid),private.registration_count(uuid),private.promote_waitlist(uuid),private.set_staff(uuid,uuid,text,integer,text),private.export_event(uuid) from public,anon,authenticated;
grant execute on function private.event_names(uuid),private.public_events(),private.division_locked(uuid),private.registration_count(uuid),private.promote_waitlist(uuid),private.set_staff(uuid,uuid,text,integer,text),private.export_event(uuid) to app_runtime;
