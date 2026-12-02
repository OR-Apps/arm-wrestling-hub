import type { DivisionFields } from "../contracts/tournaments";

// Competitive divisions are separate from the compatible legacy sex/skill eligibility fields.
export const defaultDivisions = [
  "Pro/Open",
  "Masters",
  "Woman",
  "Youth",
  "Amateur",
] as const;
export function competitionDivision(value: {
  division_name?: string;
  divisionName?: string;
  category?: string;
  skill?: string;
}) {
  if (value.division_name?.trim() || value.divisionName?.trim())
    return (value.division_name || value.divisionName)!.trim();
  if (value.category === "Women") return "Woman";
  if (value.category === "Kids") return "Youth";
  if (value.category === "Masters") return "Masters";
  if (value.category === "Custom") return "Custom";
  return value.skill === "Amateur" ? "Amateur" : "Pro/Open";
}
export function divisionEligibility(name: string) {
  return {
    category: (name === "Woman"
      ? "Women"
      : name === "Masters"
        ? "Masters"
        : name === "Youth"
          ? "Kids"
          : "Open") as DivisionFields["category"],
    skill: (name === "Amateur"
      ? "Amateur"
      : name === "Pro/Open" || name === "Semi-Pro"
        ? "Pro"
        : "Open") as DivisionFields["skill"],
  };
}
export const weightPresetIds = [
  "standard-154",
  "standard-155",
  "detailed",
  "mens-155-176",
  "semi-pro",
  "masters-two",
  "masters-three",
  "masters-45-two",
  "woman-two",
  "youth-open",
] as const;
export type WeightPresetId = (typeof weightPresetIds)[number];
export const weightPresets: {
  id: WeightPresetId;
  title: string;
  groups: string[];
  ceilings: number[];
  minAge?: number;
  category?: DivisionFields["category"];
}[] = [
  {
    id: "standard-154",
    title: "154 / 176 / 198 / 220 / 242 / over 242",
    groups: ["Pro/Open", "Amateur"],
    ceilings: [154, 176, 198, 220, 242],
  },
  {
    id: "standard-155",
    title: "155 / 172 / 190 / 210 / 230 / over 230",
    groups: ["Pro/Open", "Amateur"],
    ceilings: [155, 172, 190, 210, 230],
  },
  {
    id: "detailed",
    title: "154 / 165 / 176 / 187 / 198 / 220 / 242 / over 242",
    groups: ["Pro/Open", "Amateur"],
    ceilings: [154, 165, 176, 187, 198, 220, 242],
  },
  {
    id: "mens-155-176",
    title: "Men’s · 155 / 176 / 190 / 210 / 231 / over 231",
    groups: ["Pro/Open", "Amateur"],
    ceilings: [155, 176, 190, 210, 231],
    category: "Men",
  },
  {
    id: "semi-pro",
    title: "165 / 176 / 198 / 242 / over 242",
    groups: ["Semi-Pro"],
    ceilings: [165, 176, 198, 242],
  },
  {
    id: "masters-two",
    title: "198 / over 198 · age 40+",
    groups: ["Masters"],
    ceilings: [198],
    minAge: 40,
  },
  {
    id: "masters-three",
    title: "165 / 198 / over 198 · age 40+",
    groups: ["Masters"],
    ceilings: [165, 198],
    minAge: 40,
  },
  {
    id: "masters-45-two",
    title: "198 / over 198 · age 45+",
    groups: ["Masters"],
    ceilings: [198],
    minAge: 45,
  },
  {
    id: "woman-two",
    title: "143 / over 143",
    groups: ["Woman"],
    ceilings: [143],
  },
  {
    id: "youth-open",
    title: "All weights · set event-specific ages",
    groups: ["Youth"],
    ceilings: [],
  },
];
export type PresetSelection = {
  divisionName: string;
  presetId: WeightPresetId;
  arms: ("Right" | "Left")[];
};
export function presetClasses(selection: PresetSelection): DivisionFields[] {
  const preset = weightPresets.find((p) => p.id === selection.presetId);
  if (!preset || !preset.groups.includes(selection.divisionName))
    throw Error("Choose a weight preset available for that division.");
  return [...preset.ceilings, undefined].map((max, index) => {
    const min = index ? preset.ceilings[index - 1] : undefined;
    const label =
      max === undefined
        ? min === undefined
          ? "All weights"
          : `${min + 1}+ lb`
        : `${max} lb`;
    return {
      name: `${selection.divisionName} — ${label}`,
      divisionName: selection.divisionName,
      ...divisionEligibility(selection.divisionName),
      // A men's preset carries its entry restriction into both setup and registration.
      ...(preset.category && { category: preset.category }),
      minAge: preset.minAge,
      minWeight: min,
      maxWeight: max,
      weightUnit: "lb",
    };
  });
}
// Weight pills use the ceiling/open-ended limit; detailed bounds remain visible on the actual class choice.
export function classWeight(value: {
  name: string;
  min_weight: number | string | null;
  max_weight: number | string | null;
  weight_unit: string;
}) {
  if (value.max_weight !== null)
    return `${Number(value.max_weight)} ${value.weight_unit}`;
  if (value.min_weight !== null)
    return value.weight_unit === "lb" &&
      Number.isInteger(Number(value.min_weight))
      ? `${Number(value.min_weight) + 1}+ lb`
      : `>${value.min_weight} ${value.weight_unit}`;
  const legacy = value.name.match(/(?:—|[-–])\s*(\d+\+?)\s*(lb|kg)?$/i);
  return legacy
    ? `${legacy[1]} ${legacy[2] || value.weight_unit}`
    : "All weights";
}
export function classRange(value: {
  minWeight?: number;
  maxWeight?: number;
  weightUnit: string;
}) {
  if (value.maxWeight !== undefined)
    return `${value.minWeight === undefined ? 0 : value.minWeight + 1}–${value.maxWeight} ${value.weightUnit}`;
  return value.minWeight === undefined
    ? "All weights"
    : `${value.minWeight + 1}+ ${value.weightUnit}`;
}
