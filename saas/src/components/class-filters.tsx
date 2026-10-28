"use client";
import { useEffect, useMemo, useState } from "react";
import type { Division } from "../contracts/tournament-view";
import {
  classWeight,
  competitionDivision,
  defaultDivisions,
} from "../domain/tournament-classes";

export type ClassFilter = { arm: string; division: string; weight: string };
export const allClasses: ClassFilter = {
  arm: "All",
  division: "All",
  weight: "All",
};
export function matchesClass(item: Division, filter: ClassFilter) {
  return (
    (filter.arm === "All" || item.arm === filter.arm) &&
    (filter.division === "All" ||
      competitionDivision(item) === filter.division) &&
    (filter.weight === "All" || classWeight(item) === filter.weight)
  );
}
// One visible control vocabulary is shared by public brackets and the entrant review; no private name search enters URLs.
export function ClassFilters({
  divisions,
  value,
  onChange,
  allowAllArms = true,
}: {
  divisions: Division[];
  value: ClassFilter;
  onChange: (filter: ClassFilter) => void;
  allowAllArms?: boolean;
}) {
  const groups = [
    ...defaultDivisions,
    ...new Set(
      divisions
        .map(competitionDivision)
        .filter((n) => !defaultDivisions.some((d) => d === n)),
    ),
  ];
  const availableWeights = [
    ...new Set(
      divisions
        .filter((d) => matchesClass(d, { ...value, weight: "All" }))
        .map(classWeight),
    ),
  ].sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b));
  const row = (
    label: string,
    values: string[],
    selected: string,
    select: (value: string) => void,
    enabled: (value: string) => boolean = () => true,
  ) => (
    <div className="class-filter-row" role="group" aria-label={label}>
      <span className="class-filter-label">{label}</span>
      <div className="class-filter-options">
        {values.map((item) => (
          <button
            type="button"
            className={`filter-pill${selected === item ? " selected" : ""}`}
            key={item}
            aria-pressed={selected === item}
            disabled={!enabled(item)}
            onClick={() => select(item)}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <section
      className="class-filter-panel"
      aria-label="Arm, division and weight filters"
    >
      {row(
        "Arm",
        allowAllArms ? ["All", "Right", "Left"] : ["Right", "Left"],
        value.arm,
        (arm) => onChange({ ...value, arm, weight: "All" }),
        (arm) => arm === "All" || divisions.some((d) => d.arm === arm),
      )}
      {row(
        "Division",
        ["All", ...groups],
        value.division,
        (division) => onChange({ ...value, division, weight: "All" }),
        (group) =>
          group === "All" ||
          divisions.some(
            (d) =>
              (value.arm === "All" || d.arm === value.arm) &&
              competitionDivision(d) === group,
          ),
      )}
      {row("Weight", ["All", ...availableWeights], value.weight, (weight) =>
        onChange({ ...value, weight }),
      )}
    </section>
  );
}
// URL state can be restored/bookmarked without reading browser globals during server rendering.
export function useClassFilters(
  divisions: Division[],
  initialId: string,
  options: { prefix?: string; allArms?: boolean } = {},
) {
  const prefix = options.prefix ?? "",
    initialArm = options.allArms ? "All" : undefined;
  const initial =
    divisions.find((d) => d.id === initialId) ??
    divisions.find((d) => d.arm === "Right") ??
    divisions[0];
  const [state, setState] = useState<{
    ready: boolean;
    dirty: boolean;
    filter: ClassFilter;
    selected: string;
  }>({
    ready: false,
    dirty: false,
    filter: { ...allClasses, arm: initialArm ?? initial?.arm ?? "Right" },
    selected: initial?.id ?? "",
  });
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(location.search),
        selected = params.get(prefix + "class") ?? initialId;
      setState({
        ready: true,
        dirty:
          params.has(prefix + "arm") ||
          params.has(prefix + "division") ||
          params.has(prefix + "weight") ||
          params.has(prefix + "class"),
        filter: {
          arm:
            params.get(prefix + "arm") === "Left"
              ? "Left"
              : params.get(prefix + "arm") === "Right"
                ? "Right"
                : (initialArm ?? initial?.arm ?? "Right"),
          division: params.get(prefix + "division") ?? "All",
          weight: params.get(prefix + "weight") ?? "All",
        },
        selected,
      });
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
    // The initial snapshot selects the starting view once; polling must not reset a person's filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const matching = useMemo(
    () => divisions.filter((d) => matchesClass(d, state.filter)),
    [divisions, state.filter],
  );
  const selected = matching.some((d) => d.id === state.selected)
    ? state.selected
    : (matching[0]?.id ?? "");
  useEffect(() => {
    if (!state.ready || !state.dirty) return;
    const url = new URL(location.href);
    url.searchParams.set(prefix + "arm", state.filter.arm);
    url.searchParams.set(prefix + "division", state.filter.division);
    url.searchParams.set(prefix + "weight", state.filter.weight);
    if (!options.allArms && selected)
      url.searchParams.set(prefix + "class", selected);
    else url.searchParams.delete(prefix + "class");
    if (url.search !== location.search)
      history.replaceState(history.state, "", url);
  }, [
    state.ready,
    state.dirty,
    state.filter,
    selected,
    prefix,
    options.allArms,
  ]);
  return {
    filter: state.filter,
    setFilter: (filter: ClassFilter) =>
      setState((current) => ({ ...current, filter, dirty: true })),
    selected,
    select: (id: string) =>
      setState((current) => ({ ...current, selected: id, dirty: true })),
    matching,
  };
}
