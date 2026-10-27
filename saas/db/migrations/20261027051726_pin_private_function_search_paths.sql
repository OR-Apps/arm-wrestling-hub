-- Freeze lookup paths for the two invoker helpers flagged by hosted security advisors.
alter function private.actor_id() set search_path = '';
alter function private.elevated() set search_path = '';
