-- The owner retired every sample-event catalog record; operational tournaments and puller references are separate tables.
lock table app.sample_events in access exclusive mode;
do $$
declare removed integer;
begin
 if exists(select 1 from pg_catalog.pg_constraint where contype='f' and (conrelid='app.sample_events'::regclass or confrelid='app.sample_events'::regclass)) then
  raise exception 'Unexpected sample-event dependencies; refuse catalog cleanup';
 end if;
 delete from app.sample_events;
 get diagnostics removed=row_count;
 raise notice 'Retired sample-event catalog: % rows removed.',removed;
 insert into app.audit_events(action,reason,details) values('operator.sample_events.retire','Owner requested removal of all sample events; tournament records and puller samples are preserved.',jsonb_build_object('sampleEventsDeleted',removed));
end $$;

-- Keep old application reads compatible during rollout: the retired catalog reads empty instead of causing a grant error.
drop policy sample_events_read on app.sample_events;
create policy sample_events_read on app.sample_events for select to app_runtime using(false);

-- An older operator import must fail rather than silently repopulate the retired catalog.
create function private.reject_retired_sample_events() returns trigger language plpgsql set search_path='' as $$
begin
 raise exception 'sample_event_catalog_retired' using errcode='55000';
end $$;
revoke all on function private.reject_retired_sample_events() from public,anon,authenticated,app_runtime;
create trigger sample_event_catalog_retired before insert or update on app.sample_events for each row execute function private.reject_retired_sample_events();
