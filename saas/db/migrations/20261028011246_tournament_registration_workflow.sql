-- Account-name lookup is an explicit tournament registration capability, not a public directory or contact lookup.
create index users_registration_name_search on app.users using gin(to_tsvector('pg_catalog.simple'::regconfig,display_name)) where status='active';

create function private.search_registration_accounts(event uuid,search_term text,offset_value integer)
returns table(selection_id uuid,display_name text,nickname text,state text,country text,participant_id uuid,participant_name text)
language plpgsql stable security definer set search_path='' as $$
declare query_text text;
begin
 if not private.can_tournament(event,'registration.manage') then raise exception 'permission_denied' using errcode='42501';end if;
 if length(btrim(search_term)) not between 2 and 80 or offset_value not between 0 and 5000 then raise exception 'invalid_search' using errcode='22023';end if;
 -- Quoted lexemes and a fixed dictionary provide indexed word-prefix matching without accepting raw tsquery syntax.
 select string_agg(quote_literal(token)||':*',' & ') into query_text from unnest(tsvector_to_array(to_tsvector('pg_catalog.simple'::regconfig,search_term))) as terms(token);
 if query_text is null then return;end if;
 return query
 select pr.id,u.display_name,
  case when pr.listed then pr.nickname else '' end,
  case when pr.listed then pr.state else '' end,
  case when pr.listed then pr.country else '' end,
  ep.id,ep.display_name
 from app.users u join auth.users a on a.id=u.id join app.puller_profiles pr on pr.user_id=u.id
 left join app.event_participants ep on ep.tournament_id=event and ep.user_id=u.id
 where u.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())
  and to_tsvector('pg_catalog.simple'::regconfig,u.display_name) @@ to_tsquery('pg_catalog.simple'::regconfig,query_text)
 order by lower(u.display_name),pr.id limit 21 offset offset_value;
end $$;

-- Called inside the existing event-locked registration transaction; no walk-in is linked by matching its name.
create function private.registration_account_identity(event uuid,selection uuid,entry_name text,display_consent boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare event_row app.tournaments; selected_user uuid; person uuid;
begin
 if not private.can_tournament(event,'registration.manage') then raise exception 'permission_denied' using errcode='42501';end if;
 select * into event_row from app.tournaments where id=event for update;
 if not found then raise exception 'not_found' using errcode='P0002';end if;
 if event_row.status not in ('registration_open','check_in','running') then raise exception 'registration_not_open' using errcode='23514';end if;
 if display_consent is distinct from true or length(btrim(entry_name)) not between 1 and 150 then raise exception 'invalid_registration_identity' using errcode='23514';end if;
 select u.id into selected_user from app.puller_profiles pr join app.users u on u.id=pr.user_id join auth.users a on a.id=u.id
 where pr.id=selection and u.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now()) for share of u,a;
 if not found then raise exception 'not_found' using errcode='P0002';end if;
 select id into person from app.event_participants where tournament_id=event and user_id=selected_user for update;
 if person is null then
  insert into app.event_participants(organization_id,tournament_id,user_id,display_name,public_display,created_by)
  values(event_row.organization_id,event,selected_user,btrim(entry_name),true,private.actor_id()) returning id into person;
 end if;
 return person;
end $$;

-- An assigned entrant may read their event row for their own registration, without becoming staff or making it public.
create function private.owns_event_registration(event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active_actor() and exists(
  select 1 from app.event_participants p join app.tournaments t on t.id=p.tournament_id join app.organizations o on o.id=t.organization_id join auth.users a on a.id=p.user_id
  where p.tournament_id=event and p.user_id=private.actor_id() and o.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())
 )
$$;
create policy tournaments_entrant_read on app.tournaments for select to app_runtime using(private.owns_event_registration(id));

create or replace function private.promoter_label(event uuid) returns text language sql stable security definer set search_path='' as $$
 select o.name from app.tournaments t join app.organizations o on o.id=t.organization_id where t.id=event
  and (private.can_tournament(event,'tournament.read') or private.public_event(event) or private.owns_event_registration(event))
$$;

-- Private events stay private: only the signed-in entrant's classes/entries and event summary are returned.
create function private.owned_registration_snapshot(event uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'tournament',jsonb_build_object('id',t.id,'name',t.name,'description',t.description,'venue',t.venue,'starts_at',t.starts_at,'ends_at',t.ends_at,'time_zone',t.time_zone,
   'registration_closes_at',t.registration_closes_at,'visibility',t.visibility,'status',t.status,'table_count',t.table_count,'waiver_text',t.waiver_text,'waiver_version',t.waiver_version,'revision',t.revision,'promoter',o.name),
  'divisions',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'arm',d.arm,'category',d.category,'skill',d.skill,'min_age',d.min_age,'max_age',d.max_age,'min_weight',d.min_weight,'max_weight',d.max_weight,'weight_unit',d.weight_unit,'capacity',d.capacity,'registered',(select count(*) from app.registration_entries own_entry where own_entry.participant_id=p.id and own_entry.division_id=d.id and own_entry.status='registered')) order by d.name,d.arm)
   from app.divisions d where d.tournament_id=t.id and exists(select 1 from app.registration_entries e where e.division_id=d.id and e.participant_id=p.id)),'[]'::jsonb),
  'participants',jsonb_build_array(jsonb_build_object('id',p.id,'display_name',p.display_name)),
  'entries',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'participant_id',e.participant_id,'division_id',e.division_id,'status',e.status,'checked_in',e.checked_in,'weighed_in',e.weighed_in) order by e.created_at,e.id)
   from app.registration_entries e where e.tournament_id=t.id and e.participant_id=p.id),'[]'::jsonb),
  'brackets','[]'::jsonb,'tables','[]'::jsonb,'staff','[]'::jsonb,'events','[]'::jsonb,'permissions','[]'::jsonb,'ownParticipantId',p.id,'ownedRegistrationOnly',true
 )
 from app.tournaments t join app.organizations o on o.id=t.organization_id join app.event_participants p on p.tournament_id=t.id and p.user_id=private.actor_id()
 where t.id=event and t.visibility='private' and private.owns_event_registration(event)
$$;

revoke all on function private.search_registration_accounts(uuid,text,integer),private.registration_account_identity(uuid,uuid,text,boolean),private.owns_event_registration(uuid),private.promoter_label(uuid),private.owned_registration_snapshot(uuid) from public,anon,authenticated;
grant execute on function private.search_registration_accounts(uuid,text,integer),private.registration_account_identity(uuid,uuid,text,boolean),private.owns_event_registration(uuid),private.promoter_label(uuid),private.owned_registration_snapshot(uuid) to app_runtime;
