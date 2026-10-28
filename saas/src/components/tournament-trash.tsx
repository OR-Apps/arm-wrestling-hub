"use client";
import { DataForm, reasonField, usePost } from "./data-form";
import type {
  Tournament,
  TrashedTournament,
} from "../contracts/tournament-view";
import { tournamentStatusLabels } from "../domain/tournament-lifecycle";

// A typed name and reason prevent accidental cleanup. The server checks current ownership and revision independently.
export function DeleteTournament({
  event,
  entryCount,
  bracketCount,
  connected,
}: {
  event: Tournament;
  entryCount: number;
  bracketCount: number;
  connected: boolean;
}) {
  const post = usePost();
  return (
    <section className="card tournament-delete">
      <h2>Delete tournament</h2>
      <p>
        Move this tournament to Trash to remove it from public pages, tournament
        lists and registration. Its {entryCount} class entries and{" "}
        {bracketCount} brackets stay available for restoration. Active table
        calls are released.
      </p>
      <details>
        <summary>Delete this tournament…</summary>
        <fieldset className="action-fields" disabled={!connected}>
          <DataForm
            fields={[
              {
                name: "confirmation",
                label: "Type the tournament name to confirm",
                hint: event.name,
                maxLength: 150,
              },
              { ...reasonField, label: "Deletion reason" },
            ]}
            label="Move tournament to Trash"
            onSubmit={async (values) => {
              const result = await post(
                `/api/v1/tournaments/${event.id}/trash`,
                {
                  expectedRevision: event.revision,
                  confirmation: values.confirmation,
                  reason: values.reason,
                },
              );
              if (result.redirect) window.location.assign(result.redirect);
              return result;
            }}
          />
        </fieldset>
      </details>
    </section>
  );
}

export function TournamentTrashList({
  events,
}: {
  events: TrashedTournament[];
}) {
  const post = usePost();
  return (
    <section className="stack" aria-label="Deleted tournaments">
      <p>
        Deleted tournaments are hidden from registration and public pages.
        Restore an event to review it; registration and active tables will not
        restart automatically.
      </p>
      {!events.length && (
        <section className="card">
          <h2>Trash is empty</h2>
          <p>Only tournaments you are allowed to delete appear here.</p>
        </section>
      )}
      {events.map((event) => (
        <article className="card" key={event.id}>
          <span className="tag">In Trash</span>
          <h2>{event.name}</h2>
          <p>
            {event.promoter} · {tournamentStatusLabels[event.status]} ·{" "}
            {event.entry_count} entries · {event.bracket_count} brackets
          </p>
          <details>
            <summary>Restore tournament</summary>
            <DataForm
              fields={[
                {
                  name: "confirmation",
                  label: "Type the tournament name to restore",
                  hint: event.name,
                  maxLength: 150,
                },
                { ...reasonField, label: "Restoration reason" },
              ]}
              label="Restore tournament"
              onSubmit={async (values) => {
                const result = await post(
                  `/api/v1/tournaments/${event.id}/restore`,
                  {
                    expectedRevision: event.revision,
                    confirmation: values.confirmation,
                    reason: values.reason,
                  },
                );
                if (result.redirect) window.location.assign(result.redirect);
                return result;
              }}
            />
          </details>
        </article>
      ))}
    </section>
  );
}
