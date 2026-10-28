-- Profile visibility is a product policy, while old stored choices remain untouched for historical compatibility.
-- Account status and provider confirmation still gate publication; account contact data is never in these projections.
alter table app.puller_profiles alter column listed set default true;

-- Ignore obsolete signup metadata that could otherwise create a private profile.
create or replace function private.seed_puller_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare m jsonb;
begin
 select coalesce(raw_user_meta_data->'puller_profile','{}'::jsonb) into m from auth.users where id=new.id;
 insert into app.puller_profiles(user_id,display_name,nickname,state,country,listed)
 values(new.id,new.display_name,left(coalesce(m->>'nickname',''),60),left(coalesce(m->>'state',''),80),case when m->>'country' ~ '^[A-Z]{2}$' then m->>'country' else 'US' end,true);
 return new;
end $$;

-- Previously private active, confirmed profiles become public without rewriting account rows or enabling pending accounts.
create or replace function private.puller_public(profile uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app.puller_profiles p join app.users u on u.id=p.user_id join auth.users a on a.id=u.id where p.id=profile and u.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now()))
$$;

-- Whitelist only profile fields; the compatibility flag describes effective visibility, not the old stored preference.
create or replace function private.puller_card(profile uuid,include_own boolean default false) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'display_name',p.display_name,'nickname',p.nickname,'state',p.state,'country',p.country,'bio',p.bio,'socials',p.socials,'listed',true,'accepts_challenges',p.accepts_challenges,'revision',p.revision,'has_photo',exists(select 1 from private.puller_photos f where f.profile_id=p.id))
 from app.puller_profiles p where p.id=profile and (private.puller_public(p.id) or (include_own and p.user_id=private.actor_id() and private.active_actor()))
$$;

-- Authorized registration staff can use the same public nickname and location for every eligible active account.
create or replace function private.search_registration_accounts(event uuid,search_term text,offset_value integer)
returns table(selection_id uuid,display_name text,nickname text,state text,country text,participant_id uuid,participant_name text)
language plpgsql stable security definer set search_path='' as $$
declare query_text text;
begin
 if not private.can_tournament(event,'registration.manage') then raise exception 'permission_denied' using errcode='42501';end if;
 if length(btrim(search_term)) not between 2 and 80 or offset_value not between 0 and 5000 then raise exception 'invalid_search' using errcode='22023';end if;
 select string_agg(quote_literal(token)||':*',' & ') into query_text from unnest(tsvector_to_array(to_tsvector('pg_catalog.simple'::regconfig,search_term))) as terms(token);
 if query_text is null then return;end if;
 return query
 select pr.id,u.display_name,pr.nickname,pr.state,pr.country,ep.id,ep.display_name
 from app.users u join auth.users a on a.id=u.id join app.puller_profiles pr on pr.user_id=u.id
 left join app.event_participants ep on ep.tournament_id=event and ep.user_id=u.id
 where u.status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())
  and to_tsvector('pg_catalog.simple'::regconfig,u.display_name) @@ to_tsquery('pg_catalog.simple'::regconfig,query_text)
 order by lower(u.display_name),pr.id limit 21 offset offset_value;
end $$;
