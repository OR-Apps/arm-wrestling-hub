"use client";
import { BirthDateInput } from "./birth-date-input";
import { birthDateDigits, birthDateIso } from "../domain/birth-date";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  DataForm,
  options,
  reasonField,
  type InputField,
  type Reply,
} from "./data-form";
import type { EventSnapshot, Tournament } from "../contracts/tournament-view";
import type { TournamentCommand } from "../contracts/tournaments";
import { RegistrationAccountPicker } from "./registration-account-picker";
import type { RegistrationAccount } from "../contracts/registration-workflow";
import { useFormReady } from "./use-form-ready";
import { TournamentWizard } from "./tournament-wizard";
import { ApplyPresets } from "./preset-picker";
import { ScheduleEditor, type ScheduleInput } from "./tournament-schedule";
import {
  competitionDivision,
  defaultDivisions,
  divisionEligibility,
} from "../domain/tournament-classes";
import { ClassFilters, allClasses, matchesClass } from "./class-filters";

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
      name: "rulesText",
      label: "Tournament rules",
      type: "textarea",
      required: false,
      maxLength: 8000,
      value: event?.rules_text ?? "",
      hint: "Describe this event’s setup, starts, fouls and any supermatch-specific rules. This is separate from the registration waiver.",
    },
    {
      name: "waiverText",
      label: "Tournament waiver (optional)",
      type: "textarea",
      required: false,
      value: event?.waiver_text,
      hint: "Pullers accept this version at registration. It is frozen after entries begin.",
    },
  ];
}
function eventValues(values: Record<string, string | boolean>) {
  // Schedule children have their own controlled values; accept only declared event settings from this shared form.
  return Object.fromEntries(
    settingsFields().map((field) => [field.name, values[field.name]]),
  );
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
  return (
    <TournamentWizard
      promoters={promoters}
      administrator={administrator}
      selectedPromoter={selectedPromoter}
      fields={settingsFields(undefined, zones)}
    />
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
  const [scheduleDate, setScheduleDate] = useState(
    localTime(event.starts_at, event.time_zone).slice(0, 10),
  );
  const [schedule, setSchedule] = useState<ScheduleInput[]>(() =>
    (event.agenda ?? []).map((block) => ({
      title: block.title,
      startsAt: localTime(block.starts_at, event.time_zone),
      endsAt: localTime(block.ends_at, event.time_zone),
    })),
  );
  return (
    <DataForm
      key={event.id}
      fields={[...settingsFields(event, zones), reasonField]}
      label="Save tournament settings"
      onFieldChange={(name, value) => {
        if (name === "startsAt") setScheduleDate(String(value).slice(0, 10));
      }}
      onSubmit={async (values) => {
        const result = await mutate(
          {
            type: "configure",
            settings: { ...eventValues(values), schedule },
            reason: values.reason,
          } as unknown as TournamentCommand,
          baseline.current,
        );
        baseline.current = result.revision ?? baseline.current;
        return result;
      }}
    >
      <ScheduleEditor
        value={schedule}
        onChange={setSchedule}
        eventDate={scheduleDate}
      />
    </DataForm>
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
      hint: "For example: 176 lb, 243+ lb, or a custom class name.",
    },
    {
      name: "divisionName",
      label: "Division",
      options: options([
        ...new Set([
          ...defaultDivisions,
          "Semi-Pro",
          "Custom",
          ...(division ? [competitionDivision(division)] : []),
        ]),
      ]),
      value: division ? competitionDivision(division) : "Pro/Open",
    },
    {
      name: "customDivisionName",
      label: "Custom division name (when Custom is selected)",
      required: false,
      maxLength: 60,
    },
    {
      name: "category",
      label: "Entry restriction",
      options: options(["Automatic", "Open", "Men", "Women"]),
      value:
        division && ["Open", "Men", "Women"].includes(division.category)
          ? division.category
          : "Automatic",
      hint: "Automatic uses the selected division’s default. Keep custom eligibility restrictions when needed.",
    },
    {
      name: "skill",
      label: "Experience level",
      options: options(["Automatic", "Open", "Amateur", "Pro"]),
      value: division?.skill ?? "Automatic",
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
      <ApplyPresets mutate={mutate} />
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
          const {
            arm,
            bothArms,
            reason,
            customDivisionName,
            category,
            skill,
            ...base
          } = values;
          const divisionName = String(
            base.divisionName === "Custom"
              ? customDivisionName || "Custom"
              : base.divisionName,
          );
          const eligibility =
            division && divisionName === competitionDivision(division)
              ? { category: division.category, skill: division.skill }
              : divisionEligibility(divisionName);
          const rules = {
            ...base,
            divisionName,
            category:
              category && category !== "Automatic"
                ? category
                : eligibility.category,
            skill: skill && skill !== "Automatic" ? skill : eligibility.skill,
          };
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
            division ? baseline.current : snapshot.tournament.revision,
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
  disabled = false,
}: {
  snapshot: EventSnapshot;
  assisted: boolean;
  onSubmit: (
    registration: Record<string, unknown>,
    accountProfileId?: string,
  ) => Promise<Reply>;
  defaultName?: string;
  disabled?: boolean;
}) {
  const ready = useFormReady();
  const [classFilter, setClassFilter] = useState(allClasses);
  const [source, setSource] = useState<"account" | "walkin">("account");
  const [account, setAccount] = useState<RegistrationAccount | null>(null);
  const [detailsVersion, setDetailsVersion] = useState(0);
  const [publicConsent, setPublicConsent] = useState(false),
    [detailsFailed, setDetailsFailed] = useState(false);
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
  const birthDateTouched = useRef(false);
  const [birthDatePrefillFailed, setBirthDatePrefillFailed] = useState(false);
  useEffect(() => {
    if (assisted || participantId || !ready) return;
    const controller = new AbortController();
    // Fetch only the effective user's private account value, never an account selected by staff or a public snapshot.
    fetch("/api/v1/profile", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if ([401, 403].includes(response.status)) return null;
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted && data && !birthDateTouched.current)
          setBirthDate(birthDateDigits(data.birthDate));
      })
      .catch(() => {
        if (!controller.signal.aborted) setBirthDatePrefillFailed(true);
      });
    return () => controller.abort();
  }, [assisted, participantId, ready]);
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
        setBirthDate(birthDateDigits(data.details?.birth_date ?? ""));
        setWeight(data.details?.weight ?? "");
        setUnit(data.details?.weight_unit ?? "lb");
        setCategory(data.details?.category ?? "Open");
        setGuardian(data.details?.guardian_name ?? "");
        setGuardianConfirmed(data.details?.guardian_confirmed ?? false);
        setLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDetailsFailed(true);
          setMessage(
            "Unable to load existing entry details. Please try selecting the competitor again.",
          );
          setFailed(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [participantId, snapshot.tournament.id, detailsVersion]);
  function resetDetails() {
    setSelected([]);
    setMessage("");
    setFailed(false);
    setDetailsFailed(false);
    setBirthDate("");
    setWeight("");
    setUnit("lb");
    setCategory("Open");
    setGuardian("");
    setGuardianConfirmed(false);
    setAcceptedVersion(0);
    setPublicConsent(false);
    setLoading(false);
  }
  function selectAccount(selected: RegistrationAccount | null) {
    resetDetails();
    setDetailsVersion((version) => version + 1);
    setAccount(selected);
    setParticipantId(selected?.participantId ?? "");
    setName(selected?.participantName ?? selected?.displayName ?? "");
    if (selected?.participantId) setLoading(true);
  }
  function choosePerson(id: string) {
    resetDetails();
    setDetailsVersion((version) => version + 1);
    setAccount(null);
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
      if (assisted && source === "account" && !account)
        throw new Error("Select an existing account before registering.");
      const reply = await onSubmit(
        {
          displayName: name,
          divisionIds: selected,
          ...(assisted && participantId && !account ? { participantId } : {}),
          publicDisplay: form.has("publicDisplay"),
          waiverAccepted: form.has("waiverAccepted"),
          ...(form.has("waiverAccepted")
            ? { waiverVersion: acceptedVersion }
            : {}),
          guardianConfirmed,
          guardianName: guardian,
          birthDate: birthDateIso(birthDate),
          weight,
          weightUnit: unit,
          category,
          allowWaitlist: form.has("allowWaitlist"),
        },
        assisted && source === "account" ? account?.selectionId : undefined,
      );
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
    <form method="post" className="action-form" onSubmit={submit}>
      <fieldset
        className="action-fields"
        disabled={!ready || disabled || pending}
      >
        {assisted && (
          <>
            <div className="toolbar" aria-label="Registration source">
              <button
                type="button"
                className={`button ${source === "account" ? "primary" : "quiet"}`}
                aria-pressed={source === "account"}
                onClick={() => {
                  setSource("account");
                  selectAccount(null);
                }}
              >
                Existing account
              </button>
              <button
                type="button"
                className={`button ${source === "walkin" ? "primary" : "quiet"}`}
                aria-pressed={source === "walkin"}
                onClick={() => {
                  setSource("walkin");
                  choosePerson("");
                }}
              >
                Walk-in / guest
              </button>
            </div>
            {source === "account" && (
              <RegistrationAccountPicker
                eventId={snapshot.tournament.id}
                selected={account}
                onSelect={selectAccount}
              />
            )}
          </>
        )}
        {assisted && source === "walkin" && (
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
        <ClassFilters
          divisions={snapshot.divisions}
          value={classFilter}
          onChange={setClassFilter}
        />
        {selected.length > 0 && (
          <p className="notice" role="status">
            Selected:{" "}
            {selected
              .map((id) => snapshot.divisions.find((d) => d.id === id))
              .filter(Boolean)
              .map((d) => `${d!.name} · ${d!.arm}`)
              .join("; ")}
          </p>
        )}
        <fieldset className="division-picker">
          <legend>Select classes and arms</legend>
          {snapshot.divisions
            .filter((d) => matchesClass(d, classFilter))
            .map((d) => {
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
            <label htmlFor="entry-category">Eligibility declaration</label>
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
                : "Match the entry restrictions set by the promoter."}
            </small>
          </div>
          <div className="field">
            <label htmlFor="entry-birth">
              Birth date (private, when age rules apply)
            </label>
            <BirthDateInput
              id="entry-birth"
              value={birthDate}
              onChange={(digits) => {
                birthDateTouched.current = true;
                setBirthDate(digits);
              }}
            />
            {birthDatePrefillFailed && (
              <small role="status">
                Your saved birth date could not be loaded. You can enter it here
                for this tournament.
              </small>
            )}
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
                    event.target.checked
                      ? snapshot.tournament.waiver_version
                      : 0,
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
          <input
            type="checkbox"
            name="publicDisplay"
            required
            checked={publicConsent}
            onChange={(event) => setPublicConsent(event.target.checked)}
          />
          I have permission to display this competitor name in public brackets
          and results.
        </label>
        <label className="checkbox-field">
          <input type="checkbox" name="allowWaitlist" defaultChecked />
          Join the waitlist if a selected class is full
        </label>
        <button
          className="button primary"
          disabled={
            pending ||
            loading ||
            detailsFailed ||
            selected.length === 0 ||
            (assisted && source === "account" && !account)
          }
        >
          {pending
            ? "Registering…"
            : assisted
              ? "Register competitor"
              : "Register for selected classes"}
        </button>
      </fieldset>
      <p
        role={failed ? "alert" : "status"}
        className={failed ? "form-message error" : "form-message"}
      >
        {message}
      </p>
    </form>
  );
}
