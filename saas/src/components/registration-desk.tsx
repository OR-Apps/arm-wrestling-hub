"use client";
import { DataForm, reasonField } from "./data-form";
import type { EventSnapshot } from "../contracts/tournament-view";
import type { Mutate } from "./tournament-forms";
import {
  registrationOpenFrom,
  registrationOpeningProblem,
} from "../domain/registration-readiness";

// One event-day desk connects setup, publication, entry and sharing while preserving the server's authoritative commands.
export function RegistrationDesk({
  snapshot,
  connected,
  clock,
  mutate,
  navigate,
  showSetup = true,
}: {
  snapshot: EventSnapshot;
  connected: boolean;
  clock: number;
  mutate: Mutate;
  navigate: (tab: string) => void;
  showSetup?: boolean;
}) {
  const event = snapshot.tournament,
    can = (permission: string) => snapshot.permissions.includes(permission);
  const registered = snapshot.entries.filter(
      (entry) => entry.status === "registered",
    ),
    waitlisted = snapshot.entries.filter(
      (entry) => entry.status === "waitlisted",
    );
  const competitors = new Set(
    [...registered, ...waitlisted].map((entry) => entry.participant_id),
  ).size;
  const problem = registrationOpeningProblem(
    event,
    snapshot.divisions.length,
    clock,
  );
  const deadlinePassed =
    !!event.registration_closes_at &&
    new Date(event.registration_closes_at).getTime() <= clock;
  const open = event.status === "registration_open" && !deadlinePassed;
  return (
    <section
      className="card registration-desk"
      aria-label="Tournament registration desk"
    >
      <div className="registration-desk-heading">
        <div>
          <h2>Registration desk</h2>
          <p className="muted">
            {open
              ? "Registration is open. Share the link or add entrants below."
              : deadlinePassed
                ? "The deadline has passed. Review Settings before extending registration."
                : "Review your classes, then open registration and bring in your pullers."}
          </p>
        </div>
        <span className="tag">
          {event.visibility === "private"
            ? "Private · staff entry only"
            : open
              ? "Online registration open"
              : "Online registration closed"}
        </span>
      </div>
      <div className="registration-counts">
        <span>
          <strong>{competitors}</strong>{" "}
          {competitors === 1 ? "competitor" : "competitors"}
        </span>
        <span>
          <strong>{registered.length}</strong> class entries
        </span>
        <span>
          <strong>{waitlisted.length}</strong> waitlisted
        </span>
      </div>

      {can("tournament.publish") &&
        registrationOpenFrom.includes(event.status) && (
          <>
            {problem && (
              <p className="notice" role="status">
                {problem}
              </p>
            )}
            <fieldset
              className="action-fields"
              disabled={!connected || !!problem}
            >
              <DataForm
                fields={[
                  { ...reasonField, label: "Registration change reason" },
                ]}
                label={
                  event.visibility === "private"
                    ? "Open staff registration"
                    : event.status === "draft"
                      ? "Publish & open registration"
                      : event.status === "registration_closed"
                        ? "Reopen registration"
                        : "Open registration"
                }
                onSubmit={(values) =>
                  mutate({
                    type: "registration.open",
                    reason: String(values.reason),
                  })
                }
              />
            </fieldset>
          </>
        )}
      {can("tournament.publish") && event.status === "registration_open" && (
        <fieldset className="action-fields" disabled={!connected}>
          <DataForm
            fields={[{ ...reasonField, label: "Registration change reason" }]}
            label="Close registration"
            onSubmit={(values) =>
              mutate({
                type: "status",
                status: "registration_closed",
                reason: String(values.reason),
              })
            }
          />
        </fieldset>
      )}
      {showSetup && (
        <details className="registration-checklist" open>
          <summary>Review setup checklist</summary>
          <ol className="registration-steps">
            <li>
              <strong>Review event details</strong>
              <span>
                Check the date, venue, visibility, deadline and waiver.
              </span>
              {can("tournament.details") && (
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => navigate("settings")}
                >
                  Review settings
                </button>
              )}
            </li>
            <li>
              <strong>Review classes & arms</strong>
              <span>
                {snapshot.divisions.length} active classes. Right and Left
                entries are independent.
              </span>
              {can("tournament.configure") && (
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => navigate("classes")}
                >
                  Review classes
                </button>
              )}
            </li>
            <li>
              <strong>Open registration</strong>
              <span>
                {event.visibility === "private"
                  ? "Staff can add competitors; this event stays private."
                  : "Make the registration form available to signed-in pullers."}
              </span>
            </li>
            <li>
              <strong>Share or add pullers</strong>
              <div className="toolbar">
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => navigate("entrants")}
                >
                  Review pullers
                </button>
                <button
                  type="button"
                  className="button quiet"
                  onClick={() => navigate("registration")}
                >
                  Add existing account or walk-in
                </button>
                {can("registration.share") &&
                  event.published_at &&
                  event.visibility !== "private" && (
                    <button
                      type="button"
                      className="button quiet"
                      onClick={() => navigate("share")}
                    >
                      Share registration link & QR
                    </button>
                  )}
              </div>
            </li>
          </ol>
        </details>
      )}
      {!can("tournament.publish") && !open && (
        <p className="muted">
          A promoter owner, promoter administrator or platform administrator
          opens registration.
        </p>
      )}
    </section>
  );
}
