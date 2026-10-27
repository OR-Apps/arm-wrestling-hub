-- Assigned event staff can see the promoter's public label without organization-wide membership or data access.
create function private.promoter_label(event uuid) returns text language sql stable security definer set search_path='' as $$
 select o.name from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and (private.can_tournament(event,'tournament.read') or private.public_event(event))
$$;
revoke all on function private.promoter_label(uuid) from public,anon,authenticated;
grant execute on function private.promoter_label(uuid) to app_runtime;
