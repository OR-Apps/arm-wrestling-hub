"use client";
import { useState } from "react";
import { DataForm, reasonField } from "./data-form";
import { eventStatuses } from "../contracts/tournaments";
import type { Tournament } from "../contracts/tournament-view";
import {
  tournamentAvailability,
  tournamentStatusLabels,
  tournamentTransitions,
} from "../domain/tournament-lifecycle";
import {
  registrationOpenFrom,
  registrationOpeningProblem,
} from "../domain/registration-readiness";
import type { Mutate } from "./tournament-forms";

// Always distinguish the lifecycle, publication and entry state from the connection indicator.
export function TournamentAvailability({
  event,
  now,
  staff = false,
}: {
  event: Tournament;
  now: number;
  staff?: boolean;
}) {
  const state = tournamentAvailability(event, now);
  return (
    <section
      className="card tournament-availability"
      aria-label="Tournament status and visibility"
    >
      <div className="availability-grid">
        <div>
          <span>Status</span>
          <strong>{state.status}</strong>
        </div>
        <div>
          <span>Visibility</span>
          <strong>{state.publication}</strong>
        </div>
        <div className={state.open ? "entry-open" : ""}>
          <span>Registration</span>
          <strong>{state.registration}</strong>
        </div>
      </div>
      {staff && event.status === "draft" && (
        <p>
          This is a draft. Pullers cannot see or register for it yet. Publish &
          open registration from the registration desk below.
        </p>
      )}
      {staff && event.status !== "draft" && event.visibility === "unlisted" && (
        <p>
          This event is live through its link. Choose Public in Settings to show
          it in Browse tournaments.
        </p>
      )}
      {staff && event.visibility === "private" && (
        <p>
          This event supports staff entry. Choose Public in Settings to let
          pullers find and register online.
        </p>
      )}
    </section>
  );
}

// Buttons expose every lifecycle choice; server-side revision and competition checks remain authoritative.
export function TournamentStatusControls({
  event,
  classCount,
  now,
  connected,
  mutate,
}: {
  event: Tournament;
  classCount: number;
  now: number;
  connected: boolean;
  mutate: Mutate;
}) {
  const [target, setTarget] = useState("");
  const allowed = (status: string) =>
    status === "registration_open"
      ? registrationOpenFrom.includes(event.status)
      : (tournamentTransitions[event.status] ?? []).includes(status);
  const openingProblem =
    target === "registration_open"
      ? registrationOpeningProblem(event, classCount, now)
      : null;
  return (
    <section className="card" id="tournament-status-controls">
      <h2>Tournament status</h2>
      <p>
        Current status: <strong>{tournamentStatusLabels[event.status]}</strong>.
        Choose an available action, give a reason and apply it.
      </p>
      <div
        className="tournament-status-buttons"
        role="group"
        aria-label="Choose tournament status"
      >
        {eventStatuses.map((status) => (
          <button
            type="button"
            key={status}
            aria-pressed={target === status}
            className={`button ${target === status ? "primary" : "quiet"}`}
            disabled={!connected || !allowed(status)}
            onClick={() => setTarget(status)}
          >
            {tournamentStatusLabels[status]}
            {status === event.status ? " · current" : ""}
          </button>
        ))}
      </div>
      {target && allowed(target) && (
        <fieldset
          className="action-fields"
          disabled={!connected || !!openingProblem}
        >
          <p>
            Change to <strong>{tournamentStatusLabels[target]}</strong>.
            {target === "published"
              ? " This publishes the event page; registration stays closed until opened."
              : target === "registration_open"
                ? " This publishes the event if necessary and opens registration."
                : ""}
          </p>
          {openingProblem && (
            <p className="notice" role="status">
              {openingProblem}
            </p>
          )}
          <DataForm
            fields={[reasonField]}
            label="Change tournament status"
            onSubmit={async (values) => {
              const result = await mutate(
                target === "registration_open"
                  ? { type: "registration.open", reason: String(values.reason) }
                  : {
                      type: "status",
                      status: target as (typeof eventStatuses)[number],
                      reason: String(values.reason),
                    },
              );
              setTarget("");
              return result;
            }}
          />
        </fieldset>
      )}
      <p className="muted">
        Complete and finalize every bracket before marking the tournament
        complete. Use Delete tournament for test cleanup; Archived keeps the
        event in its history.
      </p>
    </section>
  );
}
