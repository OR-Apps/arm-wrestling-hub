-- Spectator queues must skip held bouts even though a hold has no public table number.
-- Only publish the bracket-local keys, and use the same visibility gate as public live tables.
create function private.public_queue_holds(event uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('bracket_id', bracket_id, 'node_key', node_key)), '[]'::jsonb)
  from app.table_assignments
  where tournament_id=event and state='held' and private.public_event(event)
$$;
revoke all on function private.public_queue_holds(uuid) from public, anon, authenticated;
grant execute on function private.public_queue_holds(uuid) to app_runtime;
