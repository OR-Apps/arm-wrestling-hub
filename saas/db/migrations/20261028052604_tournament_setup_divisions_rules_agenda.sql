-- Separate competitive division grouping from compatible historical sex/skill eligibility and immutable frozen rulesets.
alter table app.divisions add column division_name text;
update app.divisions set division_name=case when category='Women' then 'Woman' when category='Kids' then 'Youth' when category='Masters' then 'Masters' when category='Custom' then 'Custom' when skill='Amateur' then 'Amateur' else 'Pro/Open' end;
alter table app.divisions alter column division_name set not null;
alter table app.divisions add constraint divisions_group_length check(length(btrim(division_name)) between 1 and 60);
-- Compatible old API/import inserts derive a group without relabeling class names or changing eligibility.
create function private.initialize_division_group() returns trigger language plpgsql set search_path='' as $$
begin
 if new.division_name is null then
  new.division_name:=case when new.category='Women' then 'Woman' when new.category='Kids' then 'Youth' when new.category='Masters' then 'Masters' when new.category='Custom' then 'Custom' when new.skill='Amateur' then 'Amateur' else 'Pro/Open' end;
 end if;
 return new;
end $$;
revoke all on function private.initialize_division_group() from public,anon,authenticated;
create trigger initialize_division_group before insert on app.divisions for each row execute function private.initialize_division_group();
alter table app.tournaments add column rules_text text not null default '' check(length(rules_text)<=8000);
alter table app.tournaments add column agenda jsonb not null default '[]'::jsonb check(jsonb_typeof(agenda)='array' and jsonb_array_length(agenda)<=20);

-- Record every actual start/score in immutable competition history; undo cannot restore pre-competition reshuffle authority.
create index competition_started_events on app.competition_events(tournament_id) where action in ('table.start','match.score');
create function private.competition_has_started(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (private.can_tournament(event,'tournament.read') or private.public_event(event) or private.owns_event_registration(event)) and (
  exists(select 1 from app.competition_events e where e.tournament_id=event and e.action in ('table.start','match.score'))
  or exists(select 1 from app.brackets b where b.tournament_id=event and jsonb_array_length(coalesce(b.graph->'decisions','[]'::jsonb))>0)
  or exists(select 1 from app.legacy_archives a where a.tournament_id=event)
 )
$$;

-- Enrich only an already-authorized snapshot. Private entrants receive only their own class labels and no public entrant directory.
create function private.event_setup_projection(event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare staff boolean; published boolean; owned boolean; item app.tournaments;
begin
 staff:=private.can_tournament(event,'tournament.read');published:=private.public_event(event);owned:=private.owns_event_registration(event);
 if not (staff or published or owned) then return null;end if;
 select * into item from app.tournaments where id=event;
 if not found then return null;end if;
 return jsonb_build_object(
  'rules_text',item.rules_text,'agenda',item.agenda,'competitionStarted',private.competition_has_started(event),
  'divisions',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'division_name',d.division_name)) from app.divisions d
   where d.tournament_id=event and (staff or published or exists(select 1 from app.registration_entries e join app.event_participants p on p.id=e.participant_id where e.division_id=d.id and p.user_id=private.actor_id()))),'[]'::jsonb),
  -- Names and stable event-person IDs already require display consent; do not publish entry IDs, waitlists, check-in or private eligibility.
  'publicRoster',case when published then coalesce((select jsonb_agg(jsonb_build_object('participant_id',e.participant_id,'division_id',e.division_id,'status',e.status) order by e.created_at,e.id)
   from app.registration_entries e join app.event_participants p on p.id=e.participant_id where e.tournament_id=event and e.status='registered' and p.public_display),'[]'::jsonb) else '[]'::jsonb end
 );
end $$;
revoke all on function private.competition_has_started(uuid),private.event_setup_projection(uuid) from public,anon,authenticated;
grant execute on function private.competition_has_started(uuid),private.event_setup_projection(uuid) to app_runtime;
