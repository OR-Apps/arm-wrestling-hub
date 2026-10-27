-- Allow only the athlete's own committed cancellation notification; staff capabilities remain unchanged.
create policy events_self_cancellation on app.competition_events for insert to app_runtime with check(
 private.active_actor() and action='registration.cancel' and private.public_event(tournament_id)
 and exists(select 1 from app.tournaments t where t.id=tournament_id and t.organization_id=competition_events.organization_id and t.status='registration_open' and t.revision=competition_events.revision)
 and exists(select 1 from app.registration_entries e where e.id::text=payload->>'entryId' and e.tournament_id=competition_events.tournament_id and e.status='cancelled' and private.owns_participant(e.participant_id))
);
