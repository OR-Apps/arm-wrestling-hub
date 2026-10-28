"use client";
import { useId } from "react";
import type { z } from "zod";
import type { scheduleBlockSchema } from "../contracts/event-setup";
import type { Tournament } from "../contracts/tournament-view";
export type ScheduleInput = z.infer<typeof scheduleBlockSchema>;

// Promoters author event-local wall times, including the prior day; rules remain display text, separate from the competition engine and waiver.
export function ScheduleEditor({
  value,
  onChange,
  eventDate,
}: {
  value: ScheduleInput[];
  onChange: (rows: ScheduleInput[]) => void;
  eventDate?: string;
}) {
  const id = useId();
  function templates() {
    if (!eventDate) return;
    const previous = new Date(eventDate + "T12:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    const day = previous.toISOString().slice(0, 10);
    onChange([
      {
        title: "Early weigh-in",
        startsAt: day + "T18:00",
        endsAt: day + "T20:00",
      },
      {
        title: "Weigh-ins and registration",
        startsAt: eventDate + "T09:00",
        endsAt: eventDate + "T11:00",
      },
      {
        title: "Supermatches",
        startsAt: eventDate + "T11:00",
        endsAt: eventDate + "T12:00",
      },
      {
        title: "Tournament",
        startsAt: eventDate + "T12:00",
        endsAt: eventDate + "T18:00",
      },
    ]);
  }
  return (
    <section className="schedule-editor">
      <h3>Event schedule</h3>
      <p className="muted">
        Use the event time zone. Add an earlier date for the day-before
        weigh-in.
      </p>
      {!value.length && (
        <button
          type="button"
          className="button"
          onClick={templates}
          disabled={!eventDate}
        >
          Use sample tournament-day schedule
        </button>
      )}
      {value.map((row, index) => (
        <fieldset className="schedule-row" key={index}>
          <legend>Schedule block {index + 1}</legend>
          {(
            [
              ["title", "Activity", "text"],
              ["startsAt", "Starts", "datetime-local"],
              ["endsAt", "Ends", "datetime-local"],
            ] as const
          ).map(([key, label, type]) => (
            <div className="field" key={key}>
              <label htmlFor={`${id}-${index}-${key}`}>
                {label} {index + 1}
              </label>
              <input
                id={`${id}-${index}-${key}`}
                name={`schedule-${index}-${key}`}
                type={type}
                required
                maxLength={key === "title" ? 120 : 40}
                value={row[key]}
                onChange={(e) =>
                  onChange(
                    value.map((r, i) =>
                      i === index ? { ...r, [key]: e.target.value } : r,
                    ),
                  )
                }
              />
            </div>
          ))}
          <button
            type="button"
            className="button quiet"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
          >
            Remove block {index + 1}
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="button quiet"
        disabled={value.length >= 20}
        onClick={() =>
          onChange([
            ...value,
            {
              title: "",
              startsAt: eventDate ? eventDate + "T09:00" : "",
              endsAt: eventDate ? eventDate + "T10:00" : "",
            },
          ])
        }
      >
        Add schedule block
      </button>
    </section>
  );
}
export function EventScheduleAndRules({ event }: { event: Tournament }) {
  if (!event.agenda?.length && !event.rules_text) return null;
  const when = (value: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: event.time_zone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  return (
    <section className="card event-schedule-rules">
      {event.agenda?.length ? (
        <>
          <h2>Schedule</h2>
          <p className="muted">{event.time_zone}</p>
          <ol className="public-schedule">
            {event.agenda.map((block, index) => (
              <li key={index}>
                <strong>{block.title}</strong>
                <span>
                  <time dateTime={block.starts_at}>
                    {when(block.starts_at)}
                  </time>{" "}
                  – <time dateTime={block.ends_at}>{when(block.ends_at)}</time>
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {event.rules_text && (
        <>
          <h2>Tournament rules</h2>
          <p className="preserve-lines">{event.rules_text}</p>
        </>
      )}
    </section>
  );
}
