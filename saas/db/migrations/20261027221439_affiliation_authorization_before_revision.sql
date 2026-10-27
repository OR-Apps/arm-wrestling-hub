-- Reject unrelated actors before revision feedback; retain locked rechecks before any affiliation change.
create or replace function private.affiliation_command(target uuid,command text,expected integer) returns uuid language plpgsql security definer set search_path='' as $$
declare me app.puller_profiles; item app.puller_affiliations; org uuid; result uuid;
begin
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select * into me from app.puller_profiles where user_id=private.actor_id();
 if command='request' then org:=target;
 else select * into item from app.puller_affiliations where id=target for update; org:=item.organization_id;
 if item.id is null then raise exception 'not_found' using errcode='P0002';end if;
 if (command='withdraw' and item.profile_id<>me.id) or (command in ('approve','decline','revoke') and not private.can_create_tournament(org)) or command not in ('withdraw','approve','decline','revoke') then raise exception 'permission_denied' using errcode='42501';end if;
 if item.revision<>expected then raise exception 'stale_revision' using errcode='P0001';end if;
 end if;
 perform 1 from app.users where id=private.actor_id() for share;
 perform 1 from app.organizations where id=org for share;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 if command='request' then
  if expected<>0 or not private.puller_public(me.id) or not private.promoter_public(org) or exists(select 1 from app.promoter_profiles where organization_id=org and is_sample) then raise exception 'not_found' using errcode='P0002';end if;
  insert into app.puller_affiliations(profile_id,organization_id) values(me.id,org) returning id into result;
 else
  if command='withdraw' then
   if item.profile_id<>me.id or item.status not in ('pending','approved') then raise exception 'permission_denied' using errcode='42501';end if;
  elsif command in ('approve','decline','revoke') then
   if not private.can_create_tournament(org) or (command='revoke' and item.status<>'approved') or (command<>'revoke' and item.status<>'pending') then raise exception 'permission_denied' using errcode='42501';end if;
  else raise exception 'permission_denied' using errcode='42501';end if;
  update app.puller_affiliations set status=case command when 'approve' then 'approved' when 'decline' then 'declined' when 'revoke' then 'revoked' else 'withdrawn' end,revision=revision+1,updated_at=now() where id=item.id;
  result:=item.id;
 end if;
 insert into app.audit_events(actor_id,organization_id,action,reason,details) values(private.actor_id(),org,'affiliation.'||command,current_setting('app.reason',true),jsonb_build_object('affiliationId',result));
 return result;
end $$;
