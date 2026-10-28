-- Preserve the existing defined-capability gate while excluding trashed events, even for platform administrators.
-- A local regression caught the omitted gate in the preceding applied migration; that file remains immutable.
create or replace function private.can_tournament(event uuid,capability text,table_no integer default null) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from private.role_permissions where permission=capability) and exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and t.deleted_at is null and
 (private.elevated() or (o.status='active' and (exists(select 1 from app.organization_memberships m join private.role_permissions p on p.role=m.role and p.permission=capability where m.organization_id=o.id and m.user_id=private.actor_id() and m.status='active' and m.role in ('owner','admin')) or
 exists(select 1 from app.tournament_staff s join private.role_permissions p on p.role=s.role and p.permission=capability where s.tournament_id=t.id and s.user_id=private.actor_id() and s.status='active' and (s.role<>'scorekeeper' or capability='tournament.read' or s.table_number is null or s.table_number=table_no))))))
$$;
