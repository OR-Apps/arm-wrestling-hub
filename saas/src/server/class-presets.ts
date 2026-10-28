import "server-only";
import type { PoolClient } from "pg";
import {
  presetClasses,
  type PresetSelection,
} from "../domain/tournament-classes";
import { HttpError } from "./http-errors";

// Caller holds the creation/event lock and authority. Insert once, preserve identical classes, and roll back all conflicting selections.
export async function applyClassPresets(
  client: PoolClient,
  eventId: string,
  promoterId: string,
  selections: PresetSelection[],
) {
  if (new Set(selections.map((s) => s.divisionName)).size !== selections.length)
    throw new HttpError(400, "Choose one weight set per division.");
  const ids: string[] = [];
  for (const selection of selections) {
    let classes;
    try {
      classes = presetClasses(selection);
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    for (const item of classes)
      for (const arm of selection.arms) {
        const previous = (
          await client.query(
            "select * from app.divisions where tournament_id=$1 and lower(name)=lower($2) and arm=$3 and active",
            [eventId, item.name, arm],
          )
        ).rows[0];
        if (previous) {
          if (
            previous.division_name !== selection.divisionName ||
            previous.category !== item.category ||
            previous.skill !== item.skill ||
            previous.weight_unit !== item.weightUnit ||
            ["min_age", "max_age", "min_weight", "max_weight"].some(
              (key, i) =>
                (previous[key] === null ? null : Number(previous[key])) !==
                ([item.minAge, item.maxAge, item.minWeight, item.maxWeight][
                  i
                ] ?? null),
            )
          )
            throw new HttpError(
              409,
              "An existing class with this name has different rules. Review it before adding this preset.",
            );
          ids.push(previous.id);
          continue;
        }
        const row = (
          await client.query(
            "insert into app.divisions(organization_id,tournament_id,name,arm,category,skill,min_age,max_age,min_weight,max_weight,weight_unit,division_name) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id",
            [
              promoterId,
              eventId,
              item.name,
              arm,
              item.category,
              item.skill,
              item.minAge ?? null,
              item.maxAge ?? null,
              item.minWeight ?? null,
              item.maxWeight ?? null,
              item.weightUnit,
              selection.divisionName,
            ],
          )
        ).rows[0];
        ids.push(row.id);
      }
  }
  return ids;
}
