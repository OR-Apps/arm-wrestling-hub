-- Store only a digest of each handoff. The email verifier stays server-side until
-- the recipient returns with a separate one-use authorization code from Auth.
create table private.password_reset_handoffs (
  subject uuid primary key references app.users(id) on delete cascade,
  digest text unique not null check (digest ~ '^[a-f0-9]{64}$'),
  administrator uuid not null references app.users(id),
  admin_session uuid not null,
  version integer not null,
  verifier text,
  expires_at timestamptz not null
);
revoke all on private.password_reset_handoffs from public, anon, authenticated, app_runtime;

create function private.begin_password_reset(target uuid, expected integer, session_id uuid, ticket_digest text, email_verifier text)
returns text language plpgsql security definer set search_path='' as $$
declare recipient text;
begin
  if not private.elevated() or not private.valid_auth_session(private.actor_id(),session_id)
     or nullif(current_setting('app.support_id',true),'') is not null then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  select a.email into recipient from app.users u join auth.users a on a.id=u.id
    where u.id=target and u.status='active' and a.email_confirmed_at is not null
      and a.deleted_at is null and (a.banned_until is null or a.banned_until <= now())
      and u.authority_version=expected for update of u;
  if recipient is null then raise exception 'Account is unavailable or changed' using errcode='P0002'; end if;
  delete from private.password_reset_handoffs where expires_at<=now();
  insert into private.password_reset_handoffs values(target,ticket_digest,private.actor_id(),session_id,expected,email_verifier,
    now()+case when email_verifier is null then interval '1 minute' else interval '1 hour' end)
    on conflict(subject) do update set digest=excluded.digest,administrator=excluded.administrator,
      admin_session=excluded.admin_session,version=excluded.version,verifier=excluded.verifier,expires_at=excluded.expires_at;
  insert into app.audit_events(actor_id,action,reason,details) values(private.actor_id(),
    case when email_verifier is null then 'platform.password.set.requested' else 'platform.password.email.requested' end,
    current_setting('app.reason',true),jsonb_build_object('subject',target));
  return recipient;
end $$;

-- Only the Auth-side worker can consume a direct-reset ticket. The caller cannot
-- substitute a user ID. Recheck the issuing operator, session and target at use.
create function public.claim_direct_password_reset(ticket_digest text) returns uuid
language sql security definer set search_path='' as $$
  delete from private.password_reset_handoffs h using app.users u, app.users admin, auth.sessions s
  where h.digest=ticket_digest and h.verifier is null and h.expires_at>now()
    and u.id=h.subject and u.status='active' and u.authority_version=h.version
    and admin.id=h.administrator and admin.status='active' and admin.is_platform_admin
    and s.id=h.admin_session and s.user_id=admin.id and s.created_at>=admin.sessions_valid_after
    and not exists(select 1 from private.support_sessions ss where ss.auth_session_id=s.id and ss.ended_at is null and ss.expires_at>now())
  returning h.subject
$$;
-- Supabase separately consumes the PKCE code; even a leaked handoff ID cannot sign in.
create function private.claim_email_password_reset(ticket_digest text) returns table(subject uuid, verifier text)
language sql security definer set search_path='' as $$
  delete from private.password_reset_handoffs h using app.users u where h.digest=ticket_digest
    and h.verifier is not null and h.expires_at>now() and u.id=h.subject and u.status='active' and u.authority_version=h.version
    returning h.subject,h.verifier
$$;
revoke all on function private.begin_password_reset(uuid,integer,uuid,text,text),private.claim_email_password_reset(text) from public,anon,authenticated;
grant execute on function private.begin_password_reset(uuid,integer,uuid,text,text),private.claim_email_password_reset(text) to app_runtime;
revoke all on function public.claim_direct_password_reset(text) from public,anon,authenticated,app_runtime;
grant execute on function public.claim_direct_password_reset(text) to service_role;
