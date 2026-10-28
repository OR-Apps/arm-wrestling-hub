import "server-only";
import { randomUUID } from "node:crypto";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import { audit, once, readReason } from "./tournament-store";
import { validateEventDates } from "../domain/eligibility";
import type {
  createTournamentSchema,
  EventFields,
} from "../contracts/tournaments";
import type { z } from "zod";
import type { Tournament } from "../contracts/tournament-view";
import { applyClassPresets } from "./class-presets";
import { registrationOpeningProblem } from "../domain/registration-readiness";

export function eventDates(settings: EventFields) {
  try {
    return validateEventDates(settings);
  } catch (error) {
    throw new HttpError(
      400,
      error instanceof RangeError
        ? "Choose a valid IANA time zone."
        : (error as Error).message,
    );
  }
}
// Defaults are seeded once inside creation; deleted classes never reappear when opening or renaming an event.
export async function createTournament(
  actor: Identity,
  input: z.infer<typeof createTournamentSchema>,
  requestId: string,
) {
  const dates = eventDates(input);
  if (actor.is_platform_admin && !input.reason)
    throw new HttpError(
      400,
      "Give a reason for creating a promoter's tournament.",
    );
  return withIdentity(
    actor,
    input.reason ?? readReason(actor, "create tournament"),
    (client) =>
      once(client, actor, requestId, input, async () => {
        if (
          !(
            await client.query("select private.lock_creation($1) allowed", [
              input.organizationId,
            ])
          ).rows[0].allowed
        )
          throw new HttpError(404, "Promoter unavailable.");
        const id = randomUUID();
        await client.query(
          "insert into app.tournaments(id,organization_id,name,description,venue,starts_at,ends_at,time_zone,registration_closes_at,visibility,table_count,auto_assign,waiver_text,created_by,rules_text,agenda) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
          [
            id,
            input.organizationId,
            input.name,
            input.description,
            input.venue,
            dates.startsAt,
            dates.endsAt,
            input.timeZone,
            dates.closesAt,
            input.visibility,
            input.tableCount,
            input.autoAssign,
            input.waiverText,
            actor.id,
            input.rulesText ?? "",
            JSON.stringify(dates.agenda ?? []),
          ],
        );
        if (input.classPresets !== undefined) {
          await applyClassPresets(
            client,
            id,
            input.organizationId,
            input.classPresets,
          );
        } else if (input.seedDefaults) {
          const classes: [string, string, string][] = [
            ["Kids", "Kids", "Open"],
          ];
          for (const skill of ["Amateur", "Pro"])
            for (const weight of ["155", "176", "190", "210", "231", "232+"])
              classes.push([`Men ${skill} — ${weight} lb`, "Men", skill]);
          for (const weight of ["198", "199+"])
            classes.push([`Masters — ${weight} lb`, "Masters", "Open"]);
          for (const [name, category, skill] of classes)
            for (const arm of ["Right", "Left"])
              await client.query(
                "insert into app.divisions(organization_id,tournament_id,name,arm,category,skill) values($1,$2,$3,$4,$5,$6)",
                [input.organizationId, id, name, arm, category, skill],
              );
        }
        let event = (
          await client.query<Tournament>(
            "select * from app.tournaments where id=$1",
            [id],
          )
        ).rows[0];
        if (input.openRegistration) {
          const count = Number(
            (
              await client.query(
                "select count(*) from app.divisions where tournament_id=$1 and active",
                [id],
              )
            ).rows[0].count,
          );
          const problem = registrationOpeningProblem(event, count, Date.now());
          if (problem) throw new HttpError(409, problem);
          // Creating, publishing and opening are one transaction; a failed class/deadline check leaves no partial event.
          event = (
            await client.query<Tournament>(
              "update app.tournaments set status='registration_open',published_at=now() where id=$1 returning *",
              [id],
            )
          ).rows[0];
          await audit(client, actor, event, "registration.open", {
            fromCreation: true,
          });
        }
        await audit(client, actor, event, "tournament.created");
        return {
          id,
          revision: 1,
          redirect: `/tournaments/${id}`,
          message: input.openRegistration
            ? "Tournament created and registration opened."
            : "Draft created. Publish and open registration when you are ready.",
        };
      }),
  );
}
