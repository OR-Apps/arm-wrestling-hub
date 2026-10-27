-- Version sensitive user changes so two administrators cannot silently overwrite one another's authority edits.
alter table app.users add column authority_version integer not null default 1;
create function private.directory_v2(search text,offset_rows integer) returns table(id uuid,display_name text,email text,status text,is_platform_admin boolean,authority_version integer) language sql security definer set search_path='' as $$
 select d.*,u.authority_version from private.directory(search,offset_rows)d join app.users u on u.id=d.id
$$;
create function private.manage_user_v2(subject uuid,new_name text,new_status text,administrator boolean,expected integer) returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('platform-administrator-management'));
 if not private.elevated() or not private.active_actor() or nullif(current_setting('app.support_id',true),'') is not null then raise exception 'permission_denied' using errcode='42501';end if;
 perform 1 from app.users where id=subject and authority_version=expected for update;
 if not found then raise exception 'stale_revision' using errcode='P0001';end if;
 if administrator and not exists(select 1 from auth.users where id=subject and email_confirmed_at is not null) then raise exception 'confirm_email_first' using errcode='23514';end if;
 perform private.manage_user(subject,new_name,new_status,administrator);
 update app.users set authority_version=authority_version+1 where id=subject;
end $$;
revoke execute on function private.manage_user(uuid,text,text,boolean) from app_runtime;

-- Exact event-scoped lookup supports directors without exposing a global user directory or email list.
create function private.find_event_user(event uuid,exact_email text) returns table(id uuid,display_name text) language plpgsql security definer set search_path='' as $$
begin
 if not private.can_tournament(event,'tournament.staff') then raise exception 'permission_denied' using errcode='42501';end if;
 return query select u.id,u.display_name from app.users u join auth.users a on a.id=u.id where lower(a.email)=lower(exact_email) and u.status='active';
end $$;
create function private.event_staff_labels(event uuid) returns table(user_id uuid,display_name text,role text,table_number integer,status text) language sql stable security definer set search_path='' as $$
 select s.user_id,u.display_name,s.role,s.table_number,s.status from app.tournament_staff s join app.users u on u.id=s.user_id where s.tournament_id=event and (private.can_tournament(event,'tournament.staff') or (s.user_id=private.actor_id() and private.can_tournament(event,'tournament.read')))
$$;
-- Serialize ownership edits with activation changes and forbid ownership transfers during support.
create or replace function private.manage_membership(org uuid,subject uuid,new_role text,new_status text) returns void language plpgsql security definer set search_path='' as $$
declare own boolean;existing_owner boolean;
begin
 perform pg_advisory_xact_lock(hashtext('platform-administrator-management'));
 perform 1 from app.organizations where id=org for update;
 if not private.active_actor() then raise exception 'permission_denied' using errcode='42501';end if;
 select exists(select 1 from app.organization_memberships where organization_id=org and user_id=private.actor_id() and role='owner' and status='active') into own;
 select exists(select 1 from app.organization_memberships where organization_id=org and user_id=subject and role='owner' and status='active') into existing_owner;
 if nullif(current_setting('app.support_id',true),'') is not null and (new_role='owner' or existing_owner) then raise exception 'permission_denied' using errcode='42501';end if;
 if not private.elevated() and (not private.can_create_tournament(org) or ((new_role='owner' or existing_owner) and not own)) then raise exception 'permission_denied' using errcode='42501';end if;
 if new_role not in ('owner','admin','director','scorekeeper') or new_status not in ('active','revoked') or not exists(select 1 from app.users where id=subject and status='active') then raise exception 'invalid_membership' using errcode='23514';end if;
 if existing_owner and (new_role<>'owner' or new_status<>'active') and not exists(select 1 from app.organization_memberships m join app.users u on u.id=m.user_id where m.organization_id=org and m.user_id<>subject and m.role='owner' and m.status='active' and u.status='active') then raise exception 'last_owner' using errcode='23514';end if;
 insert into app.organization_memberships(organization_id,user_id,role,status) values(org,subject,new_role,new_status) on conflict(organization_id,user_id) do update set role=excluded.role,status=excluded.status;
 insert into app.audit_events(actor_id,organization_id,action,reason,details) values(private.actor_id(),org,'promoter.membership.updated',current_setting('app.reason',true),jsonb_build_object('subject',subject,'role',new_role,'status',new_status));
end $$;
revoke all on function private.directory_v2(text,integer),private.manage_user_v2(uuid,text,text,boolean,integer),private.find_event_user(uuid,text),private.event_staff_labels(uuid) from public,anon,authenticated;
grant execute on function private.directory_v2(text,integer),private.manage_user_v2(uuid,text,text,boolean,integer),private.find_event_user(uuid,text),private.event_staff_labels(uuid) to app_runtime;
