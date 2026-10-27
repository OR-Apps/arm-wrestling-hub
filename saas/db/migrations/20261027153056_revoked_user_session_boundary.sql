-- Deactivation invalidates existing application sessions permanently without writing to Supabase's managed Auth tables.
alter table app.users add column sessions_valid_after timestamptz not null default '-infinity';
create function private.valid_auth_session(subject uuid,session uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.actor_id()=subject and private.active_actor() and exists(select 1 from auth.sessions s join app.users u on u.id=s.user_id where s.id=session and s.user_id=subject and s.created_at>=u.sessions_valid_after and u.status='active')
$$;
create or replace function private.manage_user_v2(subject uuid,new_name text,new_status text,administrator boolean,expected integer) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('platform-administrator-management'));
 if not private.elevated() or not private.active_actor() or nullif(current_setting('app.support_id',true),'') is not null then raise exception 'permission_denied' using errcode='42501';end if;
 perform 1 from app.users where id=subject and authority_version=expected for update;
 if not found then raise exception 'stale_revision' using errcode='P0001';end if;
 if administrator and not exists(select 1 from auth.users where id=subject and email_confirmed_at is not null) then raise exception 'confirm_email_first' using errcode='23514';end if;
 perform private.manage_user(subject,new_name,new_status,administrator);
 update app.users set authority_version=authority_version+1,sessions_valid_after=case when new_status='deactivated' then now() else sessions_valid_after end where id=subject;
end $$;
revoke all on function private.valid_auth_session(uuid,uuid) from public,anon,authenticated;
grant execute on function private.valid_auth_session(uuid,uuid) to app_runtime;
