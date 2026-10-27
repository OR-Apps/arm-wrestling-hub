-- A routine status change on an already public event is not a new-tournament publication.
create or replace function private.promoter_tournament_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.visibility='public' and new.published_at is not null and new.status in ('published','registration_open','registration_closed','check_in','running','completed') then
  if tg_op='INSERT' then
   perform private.enqueue_promoter_event(new.organization_id,'tournament',new.id,new.name,'A new tournament has been published. View the event for dates, classes and registration details.');
  elsif old.visibility<>'public' or old.published_at is null or old.status='draft' then
   perform private.enqueue_promoter_event(new.organization_id,'tournament',new.id,new.name,'A new tournament has been published. View the event for dates, classes and registration details.');
  end if;
 end if;
 return new;
end $$;
