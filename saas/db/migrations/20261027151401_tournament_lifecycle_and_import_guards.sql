-- Directors configure divisions and event-day tables; publishing and event identity remain owner/admin actions.
insert into private.role_permissions values('owner','tournament.details'),('admin','tournament.details'),('owner','tournament.publish'),('admin','tournament.publish');
create or replace function private.can_tournament(event uuid,capability text,table_no integer default null) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(select 1 from private.role_permissions where permission=capability) and exists(select 1 from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event and
 (private.elevated() or (o.status='active' and (exists(select 1 from app.organization_memberships m join private.role_permissions p on p.role=m.role and p.permission=capability where m.organization_id=o.id and m.user_id=private.actor_id() and m.status='active' and m.role in ('owner','admin')) or
 exists(select 1 from app.tournament_staff s join private.role_permissions p on p.role=s.role and p.permission=capability where s.tournament_id=t.id and s.user_id=private.actor_id() and s.status='active' and (s.role<>'scorekeeper' or capability='tournament.read' or s.table_number is null or s.table_number=table_no))))))
$$;
drop policy tournaments_update on app.tournaments;
create policy tournaments_update on app.tournaments for update to app_runtime using(private.can_tournament(id,'tournament.details')) with check(private.can_tournament(id,'tournament.details'));
create function private.set_event_tables(event uuid,count integer,automatic boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.can_tournament(event,'table.manage') then raise exception 'permission_denied' using errcode='42501';end if;
 perform 1 from app.tournaments where id=event for update;
 if count not between 1 and 20 or exists(select 1 from app.table_assignments where tournament_id=event and table_number>count) or exists(select 1 from app.tournament_staff where tournament_id=event and status='active' and table_number>count) then raise exception 'table_configuration_conflict' using errcode='23514';end if;
 update app.tournaments set table_count=count,auto_assign=automatic where id=event;
end $$;
alter table app.legacy_archives add column source_map jsonb not null default '{}';
create unique index legacy_source_promoter on app.legacy_archives(organization_id,source_hash);
revoke all on function private.set_event_tables(uuid,integer,boolean) from public,anon,authenticated;
grant execute on function private.set_event_tables(uuid,integer,boolean) to app_runtime;

-- Cancelled and waitlisted entrants are excluded from public name projections.
create or replace function private.public_snapshot(event uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case when private.public_event(t.id) then jsonb_build_object(
 'tournament',jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'venue',t.venue,'starts_at',t.starts_at,'ends_at',t.ends_at,'time_zone',t.time_zone,'status',t.status,'revision',t.revision,'registration_closes_at',t.registration_closes_at,'waiver_text',t.waiver_text,'waiver_version',t.waiver_version,'table_count',t.table_count,'promoter',o.name),
 'divisions',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'arm',d.arm,'category',d.category,'skill',d.skill,'min_age',d.min_age,'max_age',d.max_age,'min_weight',d.min_weight,'max_weight',d.max_weight,'weight_unit',d.weight_unit,'capacity',d.capacity,'registered',(select count(*) from app.registration_entries e where e.division_id=d.id and e.status='registered'))) from app.divisions d where d.tournament_id=t.id and d.active),'[]'),
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',case when p.public_display then p.display_name else 'Competitor' end)) from app.event_participants p where p.tournament_id=t.id and exists(select 1 from app.registration_entries e where e.participant_id=p.id and e.status='registered')),'[]'),
 'brackets',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'division_id',b.division_id,'version',b.version,'status',b.status,'graph',b.graph,'finalized',b.finalized)) from app.brackets b where b.tournament_id=t.id and b.status in ('running','completed')),'[]'),
 'tables',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'bracket_id',c.bracket_id,'node_key',c.node_key,'table_number',c.table_number,'state',c.state,'p1',c.p1,'p2',c.p2)) from app.table_assignments c where c.tournament_id=t.id and c.table_number is not null),'[]'),
 'events',coalesce((select jsonb_agg(x) from(select id,action,payload,revision,created_at from app.competition_events where tournament_id=t.id order by created_at desc limit 20)x),'[]'),
 'legacy', (select snapshot from app.legacy_archives where tournament_id=t.id)) else null end from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event
$$;
