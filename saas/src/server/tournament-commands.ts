import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import {
  audit,
  assertRosterOpen,
  bump,
  lockedEvent,
  once,
  permission,
  readReason,
} from "./tournament-store";
import { registerEntries, divisionRules } from "./registration";
import { eventDates } from "./tournaments";
import {
  createDraw,
  generateGraph,
  recordWinner,
  correction,
} from "../domain/bracket";
import { validateEligibility } from "../domain/eligibility";
import { registrationOpeningProblem } from "../domain/registration-readiness";
import { competitionDivision } from "../domain/tournament-classes";
import { reshuffledDraw } from "../domain/reshuffle";
import { applyClassPresets } from "./class-presets";
import type {
  TournamentCommand,
  DivisionFields,
  RegistrationInput,
} from "../contracts/tournaments";
import type {
  Tournament,
  Division,
  Bracket,
  Entry,
  TableCall,
} from "../contracts/tournament-view";

const closed = (event: Tournament) =>
  ["completed", "archived", "cancelled", "postponed"].includes(event.status);
const transitions: Record<string, string[]> = {
  draft: ["published", "cancelled"],
  published: ["draft", "registration_open", "cancelled", "postponed"],
  registration_open: [
    "registration_closed",
    "check_in",
    "cancelled",
    "postponed",
  ],
  registration_closed: [
    "registration_open",
    "check_in",
    "running",
    "cancelled",
    "postponed",
  ],
  check_in: [
    "registration_open",
    "registration_closed",
    "running",
    "cancelled",
    "postponed",
  ],
  running: ["completed", "cancelled", "postponed"],
  completed: ["archived", "running"],
  postponed: [
    "published",
    "registration_open",
    "registration_closed",
    "cancelled",
  ],
  cancelled: ["archived"],
  archived: [],
};
function capability(command: TournamentCommand) {
  if (command.type === "configure") return "tournament.details";
  if (command.type === "status" || command.type === "registration.open")
    return "tournament.publish";
  if (
    command.type.startsWith("division.") ||
    ["configure", "status"].includes(command.type)
  )
    return "tournament.configure";
  if (
    command.type.startsWith("registration.") ||
    command.type === "participant.rename"
  )
    return "registration.manage";
  if (command.type === "staff") return "tournament.staff";
  if (command.type === "match.score") return "match.record";
  if (command.type === "match.undo" || command.type === "bracket.reopen")
    return "match.correct";
  if (command.type === "bracket.finalize") return "results.publish";
  if (command.type.startsWith("table.")) return "table.manage";
  return "bracket.manage";
}
async function division(client: PoolClient, eventId: string, id: string) {
  const item = (
    await client.query<Division>(
      "select * from app.divisions where id=$1 and tournament_id=$2 and active",
      [id, eventId],
    )
  ).rows[0];
  if (!item) throw new HttpError(404, "Division not found.");
  return item;
}
async function bracket(client: PoolClient, eventId: string, id: string) {
  const item = (
    await client.query<Bracket>(
      "select * from app.brackets where id=$1 and tournament_id=$2 and status in ('running','completed') for update",
      [id, eventId],
    )
  ).rows[0];
  if (!item) throw new HttpError(404, "Bracket not found.");
  return item;
}
async function checkExistingEligibility(
  client: PoolClient,
  event: Tournament,
  divisionId: string,
  rules: DivisionFields,
  participantId: string | null = null,
) {
  const existing = (
    await client.query(
      "select p.*,p.birth_date::text birth_date from app.participant_private p join app.registration_entries e on e.participant_id=p.participant_id where e.division_id=$1 and e.status<>'cancelled' and ($2::uuid is null or p.participant_id=$2)",
      [divisionId, participantId],
    )
  ).rows;
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: event.time_zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(event.starts_at));
  for (const person of existing) {
    const input = {
      birthDate: person.birth_date
        ? String(person.birth_date).slice(0, 10)
        : "",
      weight: person.weight ? Number(person.weight) : undefined,
      weightUnit: person.weight_unit,
      category: person.category,
      guardianName: person.guardian_name,
      guardianConfirmed: person.guardian_confirmed,
    } as RegistrationInput;
    try {
      validateEligibility(input, rules, date, true);
    } catch {
      throw new HttpError(
        409,
        "Existing registrations do not meet those rules. Amend their entries before changing the division.",
      );
    }
  }
}
async function addDivision(
  client: PoolClient,
  event: Tournament,
  rules: DivisionFields,
  arm: string,
) {
  await client.query(
    "insert into app.divisions(organization_id,tournament_id,name,arm,category,skill,min_age,max_age,min_weight,max_weight,weight_unit,capacity,division_name) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
    [
      event.organization_id,
      event.id,
      rules.name,
      arm,
      rules.category,
      rules.skill,
      rules.minAge ?? null,
      rules.maxAge ?? null,
      rules.minWeight ?? null,
      rules.maxWeight ?? null,
      rules.weightUnit,
      rules.capacity ?? null,
      competitionDivision(rules),
    ],
  );
}
async function reserveTable(
  client: PoolClient,
  event: Tournament,
  item: Bracket,
  nodeKey: string,
  number: number,
) {
  if (number > event.table_count)
    throw new HttpError(400, "Choose a configured table.");
  const node = item.graph.nodes.find((n) => n.id === nodeKey);
  if (!node || node.state !== "ready" || item.status !== "running")
    throw new HttpError(409, "This match is not ready.");
  const current = (
    await client.query<TableCall>(
      "select * from app.table_assignments where bracket_id=$1 and node_key=$2",
      [item.id, nodeKey],
    )
  ).rows[0];
  if (current)
    await client.query("delete from app.table_assignments where id=$1", [
      current.id,
    ]);
  if (
    (
      await client.query(
        "select exists(select 1 from app.table_assignments where tournament_id=$1 and table_number=$2) busy",
        [event.id, number],
      )
    ).rows[0].busy
  )
    throw new HttpError(409, "That table already has a match.");
  if (
    (
      await client.query(
        "select exists(select 1 from app.participant_reservations where tournament_id=$1 and participant_id=any($2::uuid[])) busy",
        [event.id, [node.p1, node.p2]],
      )
    ).rows[0].busy
  )
    throw new HttpError(
      409,
      "A competitor is already called to another table, including their other arm or class.",
    );
  const id = randomUUID();
  await client.query(
    "insert into app.table_assignments(id,organization_id,tournament_id,bracket_id,node_key,table_number,p1,p2) values($1,$2,$3,$4,$5,$6,$7,$8)",
    [
      id,
      event.organization_id,
      event.id,
      item.id,
      nodeKey,
      number,
      node.p1,
      node.p2,
    ],
  );
  for (const person of [node.p1, node.p2])
    await client.query(
      "insert into app.participant_reservations values($1,$2,$3,$4)",
      [event.organization_id, event.id, person, id],
    );
}

// Every event command rechecks permission after the aggregate lock and commits its revision/audit/receipt together.
export function runTournamentCommand(
  actor: Identity,
  eventId: string,
  expectedRevision: number,
  command: TournamentCommand,
  requestId: string,
) {
  const reason =
    "reason" in command ? command.reason : readReason(actor, command.type);
  return withIdentity(
    actor,
    reason ?? readReason(actor, command.type),
    (client) =>
      once(
        client,
        actor,
        requestId,
        { eventId, expectedRevision, command },
        async () => {
          const event = await lockedEvent(client, eventId, expectedRevision);
          const ownCancel =
            command.type === "registration.cancel" &&
            (
              await client.query(
                "select exists(select 1 from app.registration_entries where id=$1 and tournament_id=$2 and private.owns_participant(participant_id)) owned",
                [command.entryId, event.id],
              )
            ).rows[0].owned;
          let tableNo: number | null = null;
          if (command.type === "match.score")
            tableNo =
              (
                await client.query(
                  "select table_number from app.table_assignments where bracket_id=$1 and node_key=$2 and tournament_id=$3",
                  [command.bracketId, command.nodeKey, event.id],
                )
              ).rows[0]?.table_number ?? null;
          if (!ownCancel)
            await permission(client, event.id, capability(command), tableNo);
          if (
            closed(event) &&
            ![
              "status",
              "configure",
              "bracket.reopen",
              "registration.open",
            ].includes(command.type)
          )
            throw new HttpError(
              409,
              "Reopen this tournament before changing competition data.",
            );
          const details: Record<string, unknown> = {};
          let rebalance = false;
          if (command.type === "registration.open") {
            const count = Number(
              (
                await client.query(
                  "select count(*) from app.divisions where tournament_id=$1 and active",
                  [event.id],
                )
              ).rows[0].count,
            );
            const problem = registrationOpeningProblem(
              event,
              count,
              Date.now(),
            );
            if (problem) throw new HttpError(409, problem);
            // Publishing and opening commit together, with one revision/receipt/audit rather than two uncertain browser commands.
            await client.query(
              "update app.tournaments set status='registration_open',published_at=coalesce(published_at,now()) where id=$1",
              [event.id],
            );
            details.status = "registration_open";
          } else if (command.type === "configure") {
            const dates = eventDates(command.settings);
            await client.query("select private.set_event_tables($1,$2,$3)", [
              event.id,
              command.settings.tableCount,
              command.settings.autoAssign,
            ]);
            const used =
              (
                await client.query(
                  "select max(table_number) maximum from app.table_assignments where tournament_id=$1",
                  [event.id],
                )
              ).rows[0].maximum ?? 0;
            if (used > command.settings.tableCount)
              throw new HttpError(
                409,
                "Move matches off higher-numbered tables before reducing the table count.",
              );
            const revised = {
              ...event,
              starts_at: dates.startsAt,
              time_zone: command.settings.timeZone,
            };
            const divisions = (
              await client.query<Division>(
                "select * from app.divisions where tournament_id=$1 and active",
                [event.id],
              )
            ).rows;
            if (
              new Date(event.starts_at).toISOString() !== dates.startsAt ||
              event.time_zone !== revised.time_zone
            )
              for (const item of divisions)
                await checkExistingEligibility(
                  client,
                  revised,
                  item.id,
                  divisionRules(item),
                );
            if (
              command.settings.waiverText !== event.waiver_text &&
              (
                await client.query(
                  "select exists(select 1 from app.registration_entries where tournament_id=$1 and status<>'cancelled') occupied",
                  [event.id],
                )
              ).rows[0].occupied
            )
              throw new HttpError(
                409,
                "The waiver is frozen after registration begins. Use a new event for a different waiver.",
              );
            await client.query(
              "update app.tournaments set name=$1,description=$2,venue=$3,starts_at=$4,ends_at=$5,time_zone=$6,registration_closes_at=$7,visibility=$8,table_count=$9,auto_assign=$10,waiver_version=waiver_version+case when waiver_text<>$11 then 1 else 0 end,waiver_text=$11,rules_text=coalesce($13,rules_text),agenda=coalesce($14::jsonb,agenda) where id=$12",
              [
                command.settings.name,
                command.settings.description,
                command.settings.venue,
                dates.startsAt,
                dates.endsAt,
                command.settings.timeZone,
                dates.closesAt,
                command.settings.visibility,
                command.settings.tableCount,
                command.settings.autoAssign,
                command.settings.waiverText,
                event.id,
                command.settings.rulesText ?? null,
                dates.agenda === undefined
                  ? null
                  : JSON.stringify(dates.agenda),
              ],
            );
            rebalance = true;
          } else if (command.type === "status") {
            if (!transitions[event.status]?.includes(command.status))
              throw new HttpError(
                409,
                "That tournament status transition is not available.",
              );
            if (command.status === "registration_open") {
              const count = Number(
                (
                  await client.query(
                    "select count(*) from app.divisions where tournament_id=$1 and active",
                    [event.id],
                  )
                ).rows[0].count,
              );
              const problem = registrationOpeningProblem(
                event,
                count,
                Date.now(),
              );
              if (problem) throw new HttpError(409, problem);
            }
            if (
              command.status === "draft" &&
              (
                await client.query(
                  "select exists(select 1 from app.registration_entries where tournament_id=$1) occupied",
                  [event.id],
                )
              ).rows[0].occupied
            )
              throw new HttpError(
                409,
                "An event with registrations cannot become an unpublished draft.",
              );
            if (command.status === "completed") {
              const counts = (
                await client.query(
                  "select count(*)::int total,count(*) filter(where status='completed' and finalized)::int done from app.brackets where tournament_id=$1 and status in ('running','completed')",
                  [event.id],
                )
              ).rows[0];
              if (!counts.total || counts.total !== counts.done)
                throw new HttpError(
                  409,
                  "Complete and finalize every active bracket first.",
                );
            }
            if (
              command.status === "published" &&
              (
                await client.query(
                  "select count(*) from app.divisions where tournament_id=$1 and active",
                  [event.id],
                )
              ).rows[0].count === "0"
            )
              throw new HttpError(
                409,
                "Add at least one division before publishing.",
              );
            await client.query(
              "update app.tournaments set status=$1,published_at=case when $1='draft' then null else coalesce(published_at,now()) end where id=$2",
              [command.status, event.id],
            );
            if (
              ["cancelled", "postponed", "completed", "archived"].includes(
                command.status,
              )
            )
              await client.query(
                "delete from app.table_assignments where tournament_id=$1",
                [event.id],
              );
            else rebalance = true;
            details.status = command.status;
          } else if (command.type === "division.presets") {
            if (
              event.status === "running" ||
              (
                await client.query(
                  "select private.competition_has_started($1) started",
                  [event.id],
                )
              ).rows[0].started
            )
              throw new HttpError(
                409,
                "Add weight presets during tournament setup, before competition starts.",
              );
            details.divisionIds = await applyClassPresets(
              client,
              event.id,
              event.organization_id!,
              command.selections,
            );
          } else if (command.type === "division.create") {
            if (new Set(command.arms).size !== command.arms.length)
              throw new HttpError(400, "Choose each arm once.");
            for (const arm of command.arms)
              await addDivision(client, event, command.division, arm);
          } else if (
            command.type === "division.update" ||
            command.type === "division.remove"
          ) {
            const item = await division(client, event.id, command.divisionId);
            const targets = command.bothArms
              ? (
                  await client.query<Division>(
                    "select * from app.divisions where tournament_id=$1 and lower(name)=lower($2) and active",
                    [event.id, item.name],
                  )
                ).rows
              : [item];
            for (const target of targets) {
              await assertRosterOpen(client, target.id);
              if (command.type === "division.remove") {
                if (
                  (
                    await client.query(
                      "select exists(select 1 from app.registration_entries where division_id=$1 and status<>'cancelled') occupied",
                      [target.id],
                    )
                  ).rows[0].occupied
                )
                  throw new HttpError(
                    409,
                    "Cancel or move entries before removing this class.",
                  );
                await client.query(
                  "update app.divisions set active=false where id=$1",
                  [target.id],
                );
              } else {
                await checkExistingEligibility(
                  client,
                  event,
                  target.id,
                  command.division,
                );
                const occupied = Number(
                  (
                    await client.query(
                      "select count(*) from app.registration_entries where division_id=$1 and status='registered'",
                      [target.id],
                    )
                  ).rows[0].count,
                );
                if (
                  command.division.capacity !== undefined &&
                  command.division.capacity < occupied
                )
                  throw new HttpError(
                    409,
                    "Capacity cannot be below the existing confirmed roster.",
                  );
                const d = command.division;
                await client.query(
                  "update app.divisions set name=$1,category=$2,skill=$3,min_age=$4,max_age=$5,min_weight=$6,max_weight=$7,weight_unit=$8,capacity=$9,division_name=coalesce($11,division_name) where id=$10",
                  [
                    d.name,
                    d.category,
                    d.skill,
                    d.minAge ?? null,
                    d.maxAge ?? null,
                    d.minWeight ?? null,
                    d.maxWeight ?? null,
                    d.weightUnit,
                    d.capacity ?? null,
                    target.id,
                    d.divisionName ?? null,
                  ],
                );
              }
            }
            details.divisionIds = targets.map((target) => target.id);
          } else if (
            command.type === "registration.assisted" ||
            command.type === "registration.account"
          ) {
            Object.assign(
              details,
              await registerEntries(
                client,
                actor,
                event,
                command.registration,
                true,
                command.type === "registration.account"
                  ? command.accountProfileId
                  : undefined,
              ),
            );
          } else if (
            command.type === "registration.cancel" ||
            command.type === "registration.move" ||
            command.type === "registration.checkin"
          ) {
            const entry = (
              await client.query<Entry>(
                "select * from app.registration_entries where id=$1 and tournament_id=$2",
                [command.entryId, event.id],
              )
            ).rows[0];
            if (!entry || entry.status === "cancelled")
              throw new HttpError(404, "Entry not found.");
            if (command.type === "registration.checkin")
              await client.query(
                "update app.registration_entries set checked_in=$1,weighed_in=$2 where id=$3",
                [command.checkedIn, command.weighedIn, entry.id],
              );
            else {
              await assertRosterOpen(client, entry.division_id);
              if (
                ownCancel &&
                !(
                  await client.query(
                    "select private.can_tournament($1,'registration.manage') allowed",
                    [event.id],
                  )
                ).rows[0].allowed &&
                event.status !== "registration_open"
              )
                throw new HttpError(
                  409,
                  "Ask tournament staff to cancel this entry after registration closes.",
                );
              if (command.type === "registration.move") {
                const destination = await division(
                  client,
                  event.id,
                  command.divisionId,
                );
                await assertRosterOpen(client, destination.id);
                const count = Number(
                  (
                    await client.query(
                      "select private.registration_count($1) count",
                      [destination.id],
                    )
                  ).rows[0].count,
                );
                if (
                  destination.capacity !== null &&
                  count >= destination.capacity
                )
                  throw new HttpError(409, "The destination division is full.");
                await checkExistingEligibility(
                  client,
                  event,
                  entry.division_id,
                  divisionRules(destination),
                  entry.participant_id,
                );
                await client.query(
                  "insert into app.registration_entries(organization_id,tournament_id,participant_id,division_id) values($1,$2,$3,$4)",
                  [
                    event.organization_id,
                    event.id,
                    entry.participant_id,
                    destination.id,
                  ],
                );
                details.destinationId = destination.id;
              }
              await client.query(
                "update app.registration_entries set status='cancelled',checked_in=false,weighed_in=false where id=$1",
                [entry.id],
              );
              await client.query("select private.promote_waitlist($1)", [
                entry.division_id,
              ]);
            }
            details.entryId = entry.id;
          } else if (command.type === "participant.rename") {
            const locked = (
              await client.query(
                "select exists(select 1 from app.registration_entries e join app.brackets b on b.division_id=e.division_id where e.participant_id=$1 and e.tournament_id=$2 and b.status in ('running','completed')) locked",
                [command.participantId, event.id],
              )
            ).rows[0].locked;
            if (locked)
              throw new HttpError(
                409,
                "Cancel active brackets before changing this competitor's name.",
              );
            if (
              !(
                await client.query(
                  "update app.event_participants set display_name=$1 where id=$2 and tournament_id=$3 returning id",
                  [command.displayName, command.participantId, event.id],
                )
              ).rowCount
            )
              throw new HttpError(404, "Competitor not found.");
            details.participantId = command.participantId;
          } else if (command.type === "bracket.start") {
            if (
              ![
                "registration_open",
                "registration_closed",
                "check_in",
                "running",
              ].includes(event.status)
            )
              throw new HttpError(
                409,
                "Open or close registration before starting a bracket.",
              );
            const item = await division(client, event.id, command.divisionId);
            await assertRosterOpen(client, item.id);
            const roster = (
              await client.query<{ participant_id: string }>(
                "select participant_id from app.registration_entries where division_id=$1 and status='registered' order by created_at,id",
                [item.id],
              )
            ).rows.map((row) => row.participant_id);
            const draw = createDraw(roster, randomBytes(32).toString("hex")),
              graph = generateGraph(draw),
              id = randomUUID();
            const version = Number(
              (
                await client.query(
                  "select coalesce(max(version),0)+1 version from app.brackets where division_id=$1",
                  [item.id],
                )
              ).rows[0].version,
            );
            await client.query(
              "insert into app.brackets(id,organization_id,tournament_id,division_id,version,status,draw,graph,ruleset_snapshot) values($1,$2,$3,$4,$5,'running',$6,$7,$8)",
              [
                id,
                event.organization_id,
                event.id,
                item.id,
                version,
                JSON.stringify(draw),
                JSON.stringify(graph),
                JSON.stringify(item),
              ],
            );
            details.bracketId = id;
            rebalance = true;
          } else if (command.type === "bracket.reshuffle") {
            const item = await bracket(client, event.id, command.bracketId);
            if (
              item.status !== "running" ||
              item.finalized ||
              item.graph.decisions.length ||
              (
                await client.query(
                  "select private.competition_has_started($1) started",
                  [event.id],
                )
              ).rows[0].started
            )
              throw new HttpError(
                409,
                "Reshuffle is available only before the first match starts or is scored in this tournament.",
              );
            // Retain the previous draw/version. Release only this draw's calls; normal scheduling rechecks cross-arm conflicts.
            const draw = reshuffledDraw(
              item.draw.filter((id): id is string => id !== null),
              item.draw,
              randomBytes(32).toString("hex"),
            );
            await client.query(
              "delete from app.table_assignments where bracket_id=$1",
              [item.id],
            );
            await client.query(
              "update app.brackets set status='superseded' where id=$1",
              [item.id],
            );
            const id = randomUUID(),
              version = Number(
                (
                  await client.query(
                    "select max(version)+1 version from app.brackets where division_id=$1",
                    [item.division_id],
                  )
                ).rows[0].version,
              );
            await client.query(
              "insert into app.brackets(id,organization_id,tournament_id,division_id,version,status,draw,graph,ruleset_snapshot) values($1,$2,$3,$4,$5,'running',$6,$7,$8)",
              [
                id,
                event.organization_id,
                event.id,
                item.division_id,
                version,
                JSON.stringify(draw),
                JSON.stringify(generateGraph(draw)),
                JSON.stringify(item.ruleset_snapshot),
              ],
            );
            details.bracketId = item.id;
            details.replacementBracketId = id;
            details.previousVersion = item.version;
            details.version = version;
            rebalance = true;
          } else if (
            command.type === "bracket.reset" ||
            command.type === "bracket.cancel"
          ) {
            const item = await bracket(client, event.id, command.bracketId);
            if (item.finalized)
              throw new HttpError(
                409,
                "Reopen finalized results before resetting or cancelling.",
              );
            await client.query(
              "delete from app.table_assignments where bracket_id=$1",
              [item.id],
            );
            await client.query(
              "update app.brackets set status=$1 where id=$2",
              [
                command.type === "bracket.cancel" ? "cancelled" : "superseded",
                item.id,
              ],
            );
            if (command.type === "bracket.reset") {
              const id = randomUUID(),
                version = Number(
                  (
                    await client.query(
                      "select max(version)+1 version from app.brackets where division_id=$1",
                      [item.division_id],
                    )
                  ).rows[0].version,
                );
              await client.query(
                "insert into app.brackets(id,organization_id,tournament_id,division_id,version,status,draw,graph,ruleset_snapshot) values($1,$2,$3,$4,$5,'running',$6,$7,$8)",
                [
                  id,
                  event.organization_id,
                  event.id,
                  item.division_id,
                  version,
                  JSON.stringify(item.draw),
                  JSON.stringify(generateGraph(item.draw)),
                  JSON.stringify(item.ruleset_snapshot),
                ],
              );
              details.replacementBracketId = id;
            }
            details.bracketId = item.id;
            rebalance = true;
          } else if (
            command.type === "bracket.finalize" ||
            command.type === "bracket.reopen"
          ) {
            const item = await bracket(client, event.id, command.bracketId);
            if (command.type === "bracket.finalize" && !item.graph.completed)
              throw new HttpError(
                409,
                "The reset final and all required matches must finish first.",
              );
            await client.query(
              "update app.brackets set finalized=$1 where id=$2",
              [command.type === "bracket.finalize", item.id],
            );
            details.bracketId = item.id;
          } else if (command.type === "match.score") {
            // SELECT FOR UPDATE on a bracket would require manager RLS; the event lock already serializes all commands.
            const item = (
              await client.query<Bracket>(
                "select * from app.brackets where id=$1 and tournament_id=$2 and status='running'",
                [command.bracketId, event.id],
              )
            ).rows[0];
            if (!item || item.finalized)
              throw new HttpError(
                409,
                "This bracket is unavailable or finalized.",
              );
            const next = recordWinner(
              item.graph,
              command.nodeKey,
              command.winnerId,
            );
            await client.query(
              "select private.save_scored_graph($1,$2,$3,$4)",
              [
                item.id,
                command.nodeKey,
                JSON.stringify(next),
                next.completed ? "completed" : "running",
              ],
            );
            details.bracketId = item.id;
            details.nodeKey = command.nodeKey;
            details.winnerId = command.winnerId;
          } else if (command.type === "match.undo") {
            const item = await bracket(client, event.id, command.bracketId);
            if (item.finalized)
              throw new HttpError(
                409,
                "Reopen finalized results before a correction.",
              );
            const change = correction(item.graph, command.nodeKey);
            if (
              JSON.stringify([...change.invalidated].sort()) !==
              JSON.stringify([...command.confirmedInvalidated].sort())
            )
              throw new HttpError(
                409,
                "Review the current correction impact before confirming.",
              );
            await client.query(
              "update app.brackets set graph=$1,status='running' where id=$2",
              [JSON.stringify(change.graph), item.id],
            );
            await client.query(
              "delete from app.table_assignments where bracket_id=$1 and node_key=any($2::text[])",
              [item.id, change.affected],
            );
            details.bracketId = item.id;
            details.nodeKey = command.nodeKey;
            details.invalidated = change.invalidated;
            rebalance = true;
          } else if (command.type === "table.assign") {
            await reserveTable(
              client,
              event,
              await bracket(client, event.id, command.bracketId),
              command.nodeKey,
              command.tableNumber,
            );
          } else if (
            command.type === "table.unassign" ||
            command.type === "table.start"
          ) {
            const call = (
              await client.query<TableCall>(
                "select * from app.table_assignments where id=$1 and tournament_id=$2",
                [command.assignmentId, event.id],
              )
            ).rows[0];
            if (!call) throw new HttpError(404, "Table assignment not found.");
            if (command.type === "table.start" && call.table_number === null)
              throw new HttpError(409, "Assign a table first.");
            if (command.type === "table.unassign") {
              await client.query(
                "delete from app.participant_reservations where assignment_id=$1",
                [call.id],
              );
              await client.query(
                "update app.table_assignments set state='held',table_number=null where id=$1",
                [call.id],
              );
            } else
              await client.query(
                "update app.table_assignments set state='in_progress' where id=$1",
                [call.id],
              );
            details.assignmentId = call.id;
          } else if (command.type === "table.resume") {
            await client.query("select private.set_event_tables($1,$2,true)", [
              event.id,
              event.table_count,
            ]);
            await client.query(
              "delete from app.table_assignments where tournament_id=$1 and state='held'",
              [event.id],
            );
            rebalance = true;
          } else if (command.type === "table.configure") {
            await client.query("select private.set_event_tables($1,$2,$3)", [
              event.id,
              command.tableCount,
              command.autoAssign,
            ]);
            rebalance = true;
          } else if (command.type === "staff") {
            if (
              command.tableNumber !== undefined &&
              (!Number.isInteger(command.tableNumber) ||
                command.tableNumber < 1 ||
                command.tableNumber > event.table_count)
            )
              throw new HttpError(
                400,
                "Choose a configured table or leave it blank for all tables.",
              );
            await client.query("select private.set_staff($1,$2,$3,$4,$5)", [
              event.id,
              command.userId,
              command.role,
              command.tableNumber ?? null,
              command.status,
            ]);
            details.subject = command.userId;
            details.role = command.role;
          }
          if (rebalance)
            await client.query("select private.rebalance_tables($1)", [
              event.id,
            ]);
          const revision = await bump(client, event);
          await audit(client, actor, event, command.type, details);
          await client.query(
            "insert into app.competition_events(organization_id,tournament_id,bracket_id,revision,action,payload) values($1,$2,$3,$4,$5,$6)",
            [
              event.organization_id,
              event.id,
              details.bracketId ?? null,
              revision,
              command.type,
              JSON.stringify(details),
            ],
          );
          return { revision, message: "Tournament updated.", ...details };
        },
      ),
  );
}
