-- Cross-event profile activity and all-state affiliation lookups must not scan unrelated competitors.
create index participants_puller_activity on app.event_participants(user_id,tournament_id) where user_id is not null;
create index affiliations_puller_history on app.puller_affiliations(profile_id,created_at desc);
