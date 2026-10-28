"use client";
import { useId, useState, type FormEvent } from "react";
import { usePost, type InputField } from "./data-form";
import { useFormReady } from "./use-form-ready";
import { PresetPicker, defaultPresetSelections } from "./preset-picker";
import { ScheduleEditor, type ScheduleInput } from "./tournament-schedule";
import {
  presetClasses,
  type PresetSelection,
} from "../domain/tournament-classes";

// Keep the draft atomic: moving between setup stages never creates partial server records or loses entered values.
export function TournamentWizard({
  promoters,
  administrator,
  selectedPromoter,
  fields,
}: {
  promoters: { id: string; name: string }[];
  administrator: boolean;
  selectedPromoter?: string;
  fields: InputField[];
}) {
  const ready = useFormReady(),
    post = usePost(),
    id = useId();
  const [step, setStep] = useState(0),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      fields.map((f) => [
        f.name,
        f.type === "checkbox" ? Boolean(f.value) : String(f.value ?? ""),
      ]),
    ),
  );
  const [promoter, setPromoter] = useState(
      selectedPromoter ?? promoters[0]?.id ?? "",
    ),
    [reason, setReason] = useState("");
  const [selections, setSelections] = useState<PresetSelection[]>(
      defaultPresetSelections,
    ),
    [schedule, setSchedule] = useState<ScheduleInput[]>([]);
  const count = selections.reduce(
    (n, s) => n + presetClasses(s).length * s.arms.length,
    0,
  );
  function field(f: InputField) {
    return (
      <div
        className={`field${f.type === "checkbox" ? " checkbox-field" : ""}`}
        key={f.name}
      >
        {f.type === "checkbox" ? (
          <label>
            <input
              type="checkbox"
              name={f.name}
              checked={Boolean(values[f.name])}
              onChange={(e) =>
                setValues((v) => ({ ...v, [f.name]: e.target.checked }))
              }
            />
            {f.label}
          </label>
        ) : (
          <>
            <label htmlFor={`${id}-${f.name}`}>{f.label}</label>
            {f.options ? (
              <select
                id={`${id}-${f.name}`}
                name={f.name}
                required={f.required ?? true}
                value={String(values[f.name])}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [f.name]: e.target.value }))
                }
              >
                {f.options.map((o) => (
                  <option value={o.value} key={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                id={`${id}-${f.name}`}
                name={f.name}
                required={f.required ?? true}
                maxLength={f.maxLength ?? 4000}
                value={String(values[f.name])}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [f.name]: e.target.value }))
                }
              />
            ) : (
              <input
                id={`${id}-${f.name}`}
                name={f.name}
                type={f.type ?? "text"}
                required={f.required ?? true}
                min={f.min}
                max={f.max}
                maxLength={f.maxLength}
                value={String(values[f.name])}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [f.name]: e.target.value }))
                }
              />
            )}
          </>
        )}
        {f.hint && <small>{f.hint}</small>}
      </div>
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (step < 2) {
      if (step === 1 && selections.some((s) => !s.arms.length)) {
        setMessage("Choose at least one arm for the preset classes.");
        return;
      }
      setStep(step + 1);
      return;
    }
    setPending(true);
    try {
      const opening =
        (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
        "open";
      const result = await post("/api/v1/tournaments", {
        ...values,
        organizationId: promoter,
        seedDefaults: false,
        classPresets: selections,
        schedule,
        openRegistration: opening,
        ...(reason ? { reason } : {}),
      });
      if (result.redirect) window.location.assign(result.redirect);
      else setMessage(result.message ?? "Tournament created.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  const titles = [
    "Event details",
    "Divisions & weights",
    "Schedule, rules & review",
  ];
  return (
    <section className="card tournament-wizard">
      <h2>Create your tournament</h2>
      <p className="muted">
        Set up your event and classes, then open registration immediately or
        save a draft to finish later.
      </p>
      <ol className="setup-progress" aria-label="Tournament setup steps">
        {titles.map((title, index) => (
          <li
            className={index === step ? "current" : index < step ? "done" : ""}
            aria-current={index === step ? "step" : undefined}
            key={title}
          >
            <span>{index + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      <form method="post" onSubmit={submit}>
        <fieldset className="action-fields" disabled={!ready || pending}>
          {step === 0 && (
            <>
              <div className="field">
                <label htmlFor={`${id}-promoter`}>Promoter</label>
                <select
                  id={`${id}-promoter`}
                  name="organizationId"
                  value={promoter}
                  onChange={(e) => setPromoter(e.target.value)}
                >
                  {promoters.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid two">
                {fields
                  .filter((f) => !["rulesText", "waiverText"].includes(f.name))
                  .map(field)}
              </div>
              {
                <div className="field">
                  <label htmlFor={`${id}-reason`}>Reason for this action</label>
                  <input
                    id={`${id}-reason`}
                    name="reason"
                    required={administrator}
                    minLength={8}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <small>
                    {administrator
                      ? "Required for platform administration."
                      : "Optional note for the audit history."}
                  </small>
                </div>
              }
            </>
          )}
          {step === 1 && (
            <>
              <h3>Choose default weight sets</h3>
              <p className="muted">
                Choose one set for each division. You can add or adjust custom
                classes in the draft.
              </p>
              <PresetPicker value={selections} onChange={setSelections} />
            </>
          )}
          {step === 2 && (
            <>
              <ScheduleEditor
                value={schedule}
                onChange={setSchedule}
                eventDate={String(values.startsAt ?? "").slice(0, 10)}
              />
              {fields.filter((f) => f.name === "rulesText").map(field)}
              <details>
                <summary>Registration waiver (optional)</summary>
                {fields.filter((f) => f.name === "waiverText").map(field)}
              </details>
              <section className="setup-review">
                <h3>Review your draft</h3>
                <strong>{String(values.name)}</strong>
                <p>
                  {promoters.find((p) => p.id === promoter)?.name} ·{" "}
                  {String(values.timeZone)}
                </p>
                <p>
                  {selections.length} divisions · {count} arm-specific classes ·{" "}
                  {schedule.length} schedule blocks
                </p>
                <p className="muted">
                  Save a draft for staff review, or publish and open
                  registration now.
                  {values.visibility === "private"
                    ? " This private event supports staff entry only."
                    : " Public events appear in Browse tournaments once published; unlisted events use their direct link."}
                </p>
                {!count && (
                  <p className="notice">
                    Choose at least one preset class to open registration now,
                    or save a draft and add custom classes.
                  </p>
                )}
              </section>
            </>
          )}
          <div className="toolbar setup-actions">
            {step > 0 && (
              <button
                type="button"
                className="button quiet"
                onClick={() => {
                  setMessage("");
                  setStep(step - 1);
                }}
              >
                Back
              </button>
            )}
            {step === 2 && (
              <button
                type="submit"
                name="creationAction"
                value="draft"
                className="button"
                disabled={pending}
              >
                Save draft
              </button>
            )}
            <button
              type="submit"
              name="creationAction"
              value={step === 2 ? "open" : "next"}
              className="button primary"
              disabled={pending || (step === 2 && count === 0)}
            >
              {pending
                ? "Creating…"
                : step === 0
                  ? "Continue to divisions"
                  : step === 1
                    ? "Continue to schedule & review"
                    : values.visibility === "private"
                      ? "Create & open staff entry"
                      : "Create & open registration"}
            </button>
          </div>
        </fieldset>
      </form>
      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}
    </section>
  );
}
