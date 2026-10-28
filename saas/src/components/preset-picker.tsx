"use client";
import { useId, useState } from "react";
import {
  classRange,
  defaultDivisions,
  presetClasses,
  weightPresets,
  type PresetSelection,
  type WeightPresetId,
} from "../domain/tournament-classes";
import type { Mutate } from "./tournament-forms";
import { DataForm, reasonField } from "./data-form";
import { useFormReady } from "./use-form-ready";

export const defaultPresetSelections: PresetSelection[] = defaultDivisions.map(
  (divisionName) => ({
    divisionName,
    presetId: weightPresets.find((p) => p.groups.includes(divisionName))!.id,
    arms: ["Right", "Left"],
  }),
);
// Every chosen group previews its actual numeric classes; applying a preset never replaces an edited/custom class.
export function PresetPicker({
  value,
  onChange,
}: {
  value: PresetSelection[];
  onChange: (items: PresetSelection[]) => void;
}) {
  const id = useId(),
    [arms, setArms] = useState<("Right" | "Left")[]>(
      value[0]?.arms ?? ["Right", "Left"],
    );
  function choose(group: string, preset: WeightPresetId | null) {
    onChange([
      ...value.filter((s) => s.divisionName !== group),
      ...(preset ? [{ divisionName: group, presetId: preset, arms }] : []),
    ]);
  }
  const count = value.reduce(
    (total, s) => total + presetClasses(s).length * s.arms.length,
    0,
  );
  return (
    <div className="preset-picker">
      <div
        className="toolbar"
        role="group"
        aria-label="Arms for preset classes"
      >
        {(["Right", "Left"] as const).map((arm) => (
          <label className="check-option" key={arm}>
            <input
              type="checkbox"
              name={`preset-arm-${arm}`}
              checked={arms.includes(arm)}
              onChange={(e) => {
                const next = e.target.checked
                  ? [...arms, arm]
                  : arms.filter((a) => a !== arm);
                setArms(next);
                onChange(value.map((s) => ({ ...s, arms: next })));
              }}
            />
            {arm} arm
          </label>
        ))}
      </div>
      {[...defaultDivisions, "Semi-Pro"].map((group) => {
        const selected = value.find((s) => s.divisionName === group),
          choices = weightPresets.filter((p) => p.groups.includes(group));
        return (
          <section
            className={`preset-row${selected ? " included" : ""}`}
            key={group}
          >
            <label className="check-option">
              <input
                name={`include-${group}`}
                type="checkbox"
                checked={!!selected}
                onChange={(e) =>
                  choose(group, e.target.checked ? choices[0].id : null)
                }
              />
              Include {group}
            </label>
            <div className="field">
              <label htmlFor={`${id}-${group}`}>{group} weight set</label>
              <select
                id={`${id}-${group}`}
                name={`preset-${group}`}
                disabled={!selected}
                value={selected?.presetId ?? choices[0].id}
                onChange={(e) =>
                  choose(group, e.target.value as WeightPresetId)
                }
              >
                {choices.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <p className="preset-preview">
                {presetClasses(selected)
                  .map((c) => classRange(c))
                  .join(" · ")}
              </p>
            )}
            {group === "Youth" && selected && (
              <small>
                Set the age limits to suit your event after creating the draft.
              </small>
            )}
          </section>
        );
      })}
      <div className="toolbar">
        <strong aria-live="polite">{count} arm-specific classes</strong>
        <button
          type="button"
          className="button quiet"
          onClick={() => onChange([])}
        >
          Select no preset classes
        </button>
      </div>
      <p className="muted">
        Class names use the upper weight limit. Whole-pound ranges start one
        pound above the previous limit; exact fractional weights use that
        previous cutoff exclusively. Custom classes stay available.
      </p>
    </div>
  );
}
export function ApplyPresets({ mutate }: { mutate: Mutate }) {
  const ready = useFormReady(),
    [pending, setPending] = useState(false);
  const [selections, setSelections] = useState<PresetSelection[]>([]);
  return (
    <details className="card">
      <summary>Add default weight sets</summary>
      <fieldset className="action-fields" disabled={!ready || pending}>
        <PresetPicker value={selections} onChange={setSelections} />
        <DataForm
          fields={[reasonField]}
          label="Add selected weight sets"
          onSubmit={async (values) => {
            if (!selections.length)
              throw Error("Choose at least one division and weight set.");
            setPending(true);
            try {
              return await mutate({
                type: "division.presets",
                selections,
                reason: String(values.reason),
              });
            } finally {
              setPending(false);
            }
          }}
        />
      </fieldset>
    </details>
  );
}
