"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  DataForm,
  options,
  reasonField,
  usePost,
  type InputField,
  type Reply,
} from "./data-form";
import type { EventSnapshot, Tournament } from "../contracts/tournament-view";
import type { TournamentCommand } from "../contracts/tournaments";

export type Mutate = (
  command: TournamentCommand,
  revision?: number,
) => Promise<Reply>;
function localTime(value: string, zone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
function settingsFields(
  event?: Tournament,
  zones: string[] = [],
): InputField[] {
  return [
    {
      name: "name",
      label: "Tournament name",
      value: event?.name,
      maxLength: 150,
    },
    {
      name: "description",
      label: "About this tournament",
      type: "textarea",
      required: false,
      value: event?.description,
    },
    {
      name: "venue",
      label: "Venue and address",
      required: false,
      value: event?.venue,
      maxLength: 300,
    },
    {
      name: "timeZone",
      label: "Event time zone",
      value: event?.time_zone ?? "America/Chicago",
      options: options(
        zones.length
          ? zones
          : [
              "America/Chicago",
              "America/New_York",
              "America/Denver",
              "America/Los_Angeles",
              "UTC",
            ],
      ),
    },
    {
      name: "startsAt",
      label: "Starts at",
      type: "datetime-local",
      value: event
        ? localTime(event.starts_at, event.time_zone)
        : `${new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)}T10:00`,
      hint: "Dates and deadlines use the event time zone.",
    },
    {
      name: "endsAt",
      label: "Ends at (optional)",
      type: "datetime-local",
      required: false,
      value: event?.ends_at ? localTime(event.ends_at, event.time_zone) : "",
    },
    {
      name: "registrationClosesAt",
      label: "Registration deadline (optional)",
      type: "datetime-local",
      required: false,
      value: event?.registration_closes_at
        ? localTime(event.registration_closes_at, event.time_zone)
        : "",
    },
    {
      name: "visibility",
      label: "Event visibility",
      value: event?.visibility ?? "public",
      options: [
        { value: "public", label: "Public · listed and shareable" },
        { value: "unlisted", label: "Unlisted · anyone with the link" },
        {
          value: "private",
          label: "Private · staff workspace and assisted entry",
        },
      ],
    },
    {
      name: "tableCount",
      label: "Number of tables",
      type: "number",
      min: 1,
      max: 20,
      value: event?.table_count ?? 4,
    },
    {
      name: "autoAssign",
      label: "Automatically assign ready matches to free tables",
      type: "checkbox",
      value: event?.auto_assign ?? true,
    },
    {
      name: "waiverText",
      label: "Tournament waiver (optional)",
      type: "textarea",
      required: false,
      value: event?.waiver_text,
      hint: "Entrants accept this version at registration. It is frozen after entries begin.",
    },
  ];
}
function eventValues(values: Record<string, string | boolean>) {
  const {
    reason: _,
    organizationId: __,
    seedDefaults: ___,
    ...settings
  } = values;
  void _;
  void __;
  void ___;
  return settings;
}
export function TournamentCreation({
  promoters,
  zones,
  administrator,
  selectedPromoter,
}: {
  promoters: { id: string; name: string }[];
  zones: string[];
  administrator: boolean;
  selectedPromoter?: string;
}) {
  const post = usePost();
  return (
    <section className="card form-card">
      <h2>Set up your tournament</h2>
      <p className="muted">
        Start with a draft. Review your classes, then publish and open
        registration.
      </p>
      <DataForm
        label="Create tournament"
        fields={[
          {
            name: "organizationId",
            label: "Promoter",
            value: selectedPromoter,
            options: promoters.map((p) => ({ value: p.id, label: p.name })),
          },
          ...settingsFields(undefined, zones),
          {
            name: "seedDefaults",
            label: "Add the legacy starter classes for both arms",
            type: "checkbox",
            value: true,
            hint: "Kids, Men Amateur, Men Pro, and Masters. You can add women’s or custom classes next.",
          },
          {
            ...reasonField,
            required: administrator,
            hint: administrator
              ? "Required for platform administration."
              : "Optional note for the audit history.",
          },
        ]}
        onSubmit={async (values) => {
          const payload = {
            ...eventValues(values),
            organizationId: values.organizationId,
            seedDefaults: values.seedDefaults,
            ...(values.reason ? { reason: values.reason } : {}),
          };
          return post("/api/v1/tournaments", payload);
        }}
      />
    </section>
  );
}
export function TournamentSettings({
  event,
  zones,
  mutate,
}: {
  event: Tournament;
  zones: string[];
  mutate: Mutate;
}) {
  const baseline = useRef(event.revision);
  return (
    <DataForm
      key={event.id}
      fields={[...settingsFields(event, zones), reasonField]}
      label="Save tournament settings"
      onSubmit={async (values) => {
        const result = await mutate(
          {
            type: "configure",
            settings: eventValues(values),
            reason: values.reason,
          } as unknown as TournamentCommand,
          baseline.current,
        );
        baseline.current = result.revision ?? baseline.current;
        return result;
      }}
    />
  );
}
export function DivisionEditor({
  snapshot,
  mutate,
}: {
  snapshot: EventSnapshot;
  mutate: Mutate;
}) {
  const [editing, setEditing] = useState("");
  const baseline = useRef(snapshot.tournament.revision),
    division = snapshot.divisions.find((d) => d.id === editing);
  const fields: InputField[] = [
    {
      name: "name",
      label: "Class name",
      value: division?.name,
      maxLength: 150,
      hint: "For example: Women Amateur — 155 lb, Masters, Kids, or your own custom class.",
    },
    {
      name: "category",
      label: "Category",
      options: options(["Open", "Men", "Women", "Masters", "Kids", "Custom"]),
      value: division?.category ?? "Open",
    },
    {
      name: "skill",
      label: "Skill level",
      options: options(["Open", "Amateur", "Pro"]),
      value: division?.skill ?? "Open",
    },
    ...(!division
      ? [
          {
            name: "arm",
            label: "Arms",
            options: options(["Both", "Right", "Left"]),
            value: "Both",
          },
        ]
      : [
          {
            name: "bothArms",
            label: "Apply to both arms of this class",
            type: "checkbox",
            value: true,
          },
        ]),
    {
      name: "capacity",
      label: "Capacity per arm (optional)",
      type: "number",
      min: 2,
      max: 1024,
      required: false,
      value: division?.capacity ?? "",
    },
    {
      name: "minAge",
      label: "Minimum age (optional)",
      type: "number",
      min: 0,
      max: 120,
      required: false,
      value: division?.min_age ?? "",
    },
    {
      name: "maxAge",
      label: "Maximum age (optional)",
      type: "number",
      min: 0,
      max: 120,
      required: false,
      value: division?.max_age ?? "",
    },
    {
      name: "minWeight",
      label: "Above this weight (optional)",
      type: "number",
      min: 0,
      step: "0.01",
      required: false,
      value: division?.min_weight ?? "",
    },
    {
      name: "maxWeight",
      label: "Maximum weight (optional)",
      type: "number",
      min: 0.01,
      step: "0.01",
      required: false,
      value: division?.max_weight ?? "",
    },
    {
      name: "weightUnit",
      label: "Weight unit",
      options: options(["lb", "kg"]),
      value: division?.weight_unit ?? "lb",
    },
    ...(division ? [reasonField] : []),
  ];
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="edit-class">Add or edit a class</label>
        <select
          id="edit-class"
          value={editing}
          onChange={(event) => {
            baseline.current = snapshot.tournament.revision;
            setEditing(event.target.value);
          }}
        >
          <option value="">Add a new class</option>
          {snapshot.divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} · {d.arm}
            </option>
          ))}
        </select>
      </div>
      <DataForm
        key={editing}
        fields={fields}
        label={division ? "Save class" : "Add class"}
        onSubmit={async (values) => {
          const { arm, bothArms, reason, ...rules } = values;
          const result = await mutate(
            division
              ? ({
                  type: "division.update",
                  divisionId: division.id,
                  division: rules,
                  bothArms,
                  reason,
                } as unknown as TournamentCommand)
              : ({
                  type: "division.create",
                  division: rules,
                  arms: arm === "Both" ? ["Right", "Left"] : [arm],
                } as unknown as TournamentCommand),
            baseline.current,
          );
          baseline.current = result.revision ?? baseline.current;
          return result;
        }}
      />
      {division && (
        <details>
          <summary>Remove this class</summary>
          <p className="muted">
            Cancel or move active entries first. Generated brackets lock the
            class.
          </p>
          <DataForm
            fields={[
              {
                name: "bothArms",
                label: "Remove both arms",
                type: "checkbox",
                value: true,
              },
              reasonField,
            ]}
            label="Remove class"
            onSubmit={(values) =>
              mutate({
                type: "division.remove",
                divisionId: division.id,
                bothArms: values.bothArms,
                reason: values.reason,
              } as TournamentCommand)
            }
          />
        </details>
      )}
    </div>
  );
}

// Self and assisted registration share a stable participant identity across all selected arms and classes.
export function RegistrationForm({
  snapshot,
  assisted,
  onSubmit,
  defaultName = "",
}: {
  snapshot: EventSnapshot;
  assisted: boolean;
  onSubmit: (registration: Record<string, unknown>) => Promise<Reply>;
  defaultName?: string;
}) {
  const [participantId, setParticipantId] = useState(
      assisted ? "" : (snapshot.ownParticipantId ?? ""),
    ),
    [name, setName] = useState(defaultName),
    [selected, setSelected] = useState<string[]>([]),
    [category, setCategory] = useState("Open");
  const [birthDate, setBirthDate] = useState(""),
    [weight, setWeight] = useState(""),
    [unit, setUnit] = useState("lb"),
    [guardian, setGuardian] = useState(""),
    [guardianConfirmed, setGuardianConfirmed] = useState(false);
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [loading, setLoading] = useState(!!participantId),
    [acceptedVersion, setAcceptedVersion] = useState(0);
  useEffect(() => {
    if (!participantId) return;
    const controller = new AbortController();
    fetch(
      `/api/v1/tournaments/${snapshot.tournament.id}/participants/${participantId}`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setName(data.person.display_name);
        setBirthDate(data.details?.birth_date ?? "");
        setWeight(data.details?.weight ?? "");
        setUnit(data.details?.weight_unit ?? "lb");
        setCategory(data.details?.category ?? "Open");
        setGuardian(data.details?.guardian_name ?? "");
        setGuardianConfirmed(data.details?.guardian_confirmed ?? false);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage(
            "Unable to load existing entry details. Please try selecting the competitor again.",
          );
          setFailed(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [participantId, snapshot.tournament.id]);
  function choosePerson(id: string) {
    setParticipantId(id);
    setName(snapshot.participants.find((p) => p.id === id)?.display_name ?? "");
    setSelected([]);
    setMessage("");
    if (id) setLoading(true);
    else {
      setLoading(false);
      setBirthDate("");
      setWeight("");
      setCategory("Open");
      setGuardian("");
      setGuardianConfirmed(false);
    }
  }
  const blocked = new Set(snapshot.brackets.map((b) => b.division_id));
  const existing = snapshot.entries.filter(
    (entry) =>
      entry.participant_id === participantId && entry.status !== "cancelled",
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFailed(false);
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const reply = await onSubmit({
        displayName: name,
        divisionIds: selected,
        ...(assisted && participantId ? { participantId } : {}),
        publicDisplay: form.has("publicDisplay"),
        waiverAccepted: form.has("waiverAccepted"),
        ...(form.has("waiverAccepted")
          ? { waiverVersion: acceptedVersion }
          : {}),
        guardianConfirmed,
        guardianName: guardian,
        birthDate,
        weight,
        weightUnit: unit,
        category,
        allowWaitlist: form.has("allowWaitlist"),
      });
      const entries = Array.isArray(reply.entries)
        ? (reply.entries as { divisionId: string; status: string }[])
        : [];
      setMessage(
        entries.length
          ? `Saved for ${name}: ${entries
              .map((entry) => {
                const d = snapshot.divisions.find(
                  (d) => d.id === entry.divisionId,
                );
                return `${d?.name} · ${d?.arm}: ${entry.status}`;
              })
              .join("; ")}.`
          : (reply.message ?? "Registration saved."),
      );
      setSelected([]);
      if (
        typeof reply.participantId === "string" &&
        reply.participantId !== participantId
      ) {
        setLoading(true);
        setParticipantId(reply.participantId);
      }
    } catch (error) {
      setFailed(true);
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="action-form" onSubmit={submit}>
      {assisted && (
        <div className="field">
          <label htmlFor="existing-competitor">Competitor identity</label>
          <select
            id="existing-competitor"
            value={participantId}
            onChange={(event) => choosePerson(event.target.value)}
          >
            <option value="">New walk-in competitor</option>
            {snapshot.participants.map((p) => (
              <option value={p.id} key={p.id}>
                {p.display_name} · {p.id.slice(0, 6)}
              </option>
            ))}
          </select>
          <small>
            Select an existing person to add another class. Matching names are
            never merged.
          </small>
        </div>
      )}
      <div className="field">
        <label htmlFor="competitor-name">Competitor display name</label>
        <input
          id="competitor-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={150}
        />
      </div>
      <fieldset className="division-picker">
        <legend>Select classes and arms</legend>
        {snapshot.divisions.map((d) => {
          const enrolled = existing.find((e) => e.division_id === d.id),
            locked = blocked.has(d.id);
          return (
            <label key={d.id} className={locked || enrolled ? "muted" : ""}>
              <input
                type="checkbox"
                checked={selected.includes(d.id)}
                disabled={!!enrolled || locked}
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? [...selected, d.id]
                      : selected.filter((id) => id !== d.id),
                  )
                }
              />
              <span>
                {d.name}
                <small>
                  {d.arm} arm · {d.registered ?? 0}
                  {d.capacity ? `/${d.capacity}` : ""} registered
                  {enrolled
                    ? ` · ${enrolled.status}`
                    : locked
                      ? " · draw started"
                      : ""}
                </small>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="grid two">
        <div className="field">
          <label htmlFor="entry-category">Category declaration</label>
          <select
            id="entry-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {["Open", "Men", "Women"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <small>
            {assisted
              ? "Open allows name-only assisted entry; staff verify the class selection."
              : "Choose the matching declaration for Men or Women divisions."}
          </small>
        </div>
        <div className="field">
          <label htmlFor="entry-birth">
            Birth date (private, when age rules apply)
          </label>
          <input
            id="entry-birth"
            type="date"
            value={birthDate}
            onChange={(event) => setBirthDate(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="entry-weight">
            Weight (private, when weight rules apply)
          </label>
          <input
            id="entry-weight"
            type="number"
            min="0.01"
            step="0.01"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="entry-unit">Weight unit</label>
          <select
            id="entry-unit"
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
          >
            <option>lb</option>
            <option>kg</option>
          </select>
        </div>
      </div>
      {birthDate && (
        <div className="grid two">
          <div className="field">
            <label htmlFor="guardian-name">
              Guardian name (required for minors)
            </label>
            <input
              id="guardian-name"
              value={guardian}
              onChange={(event) => setGuardian(event.target.value)}
              maxLength={150}
            />
          </div>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={guardianConfirmed}
              onChange={(event) => setGuardianConfirmed(event.target.checked)}
            />
            Guardian confirms permission for this minor to participate
          </label>
        </div>
      )}
      {snapshot.tournament.waiver_text && (
        <div className="notice">
          <h3>
            Tournament waiver · version {snapshot.tournament.waiver_version}
          </h3>
          <p className="preserve-lines">{snapshot.tournament.waiver_text}</p>
          <label>
            <input
              type="checkbox"
              name="waiverAccepted"
              checked={acceptedVersion === snapshot.tournament.waiver_version}
              onChange={(event) =>
                setAcceptedVersion(
                  event.target.checked ? snapshot.tournament.waiver_version : 0,
                )
              }
              required
            />{" "}
            I accept this waiver
            {assisted
              ? " or confirm the participant/guardian has accepted it"
              : ""}
            .
          </label>
        </div>
      )}
      <label className="checkbox-field">
        <input type="checkbox" name="publicDisplay" required />I have permission
        to display this competitor name in public brackets and results.
      </label>
      <label className="checkbox-field">
        <input type="checkbox" name="allowWaitlist" defaultChecked />
        Join the waitlist if a selected class is full
      </label>
      <button
        className="button primary"
        disabled={pending || loading || selected.length === 0}
      >
        {pending
          ? "Registering…"
          : assisted
            ? "Register competitor"
            : "Register for selected classes"}
      </button>
      <p
        role={failed ? "alert" : "status"}
        className={failed ? "form-message error" : "form-message"}
      >
        {message}
      </p>
    </form>
  );
}
