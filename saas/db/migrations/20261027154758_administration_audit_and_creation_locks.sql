-- Serialize creation against user deactivation, promoter suspension and membership changes.
create function private.lock_creation(org uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from app.users where id in (private.actor_id(),nullif(current_setting('app.real_actor_id',true),'')::uuid) order by id for share;
 perform 1 from app.organizations where id=org for share;
 return private.can_create_tournament(org);
end $$;

-- Show both accountable identities without granting a broad private user/profile join to the runtime role.
create function private.audit_feed() returns table(id uuid,action text,reason text,created_at timestamptz,actor_name text,real_actor_name text,support_session_id uuid) language plpgsql security definer set search_path='' as $$
begin
 if not private.elevated() or not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 insert into app.audit_events(actor_id,action,reason) values(private.actor_id(),'platform.audit.read',current_setting('app.reason',true));
 return query select a.id,a.action,a.reason,a.created_at,u.display_name,r.display_name,a.support_session_id from app.audit_events a left join app.users u on u.id=a.actor_id left join app.users r on r.id=a.real_actor_id order by a.created_at desc,a.id desc limit 50;
end $$;
revoke all on function private.lock_creation(uuid),private.audit_feed() from public,anon,authenticated;
grant execute on function private.lock_creation(uuid),private.audit_feed() to app_runtime;
