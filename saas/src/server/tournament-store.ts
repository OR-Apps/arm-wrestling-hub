import "server-only";
import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { withActor, rows } from "./database";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import { capabilities } from "../contracts/tournaments";
import { competitionDivision } from "../domain/tournament-classes";
import { readyMatches, type ReadyBoard } from "../domain/ready-matches";
import type {
  EventSnapshot,
  Tournament,
  Division,
  Participant,
  Entry,
  Bracket,
  TableCall,
  EventUpdate,
} from "../contracts/tournament-view";

export const readReason = (actor: Identity, action: string) =>
  actor.support?.reason ??
  (actor.is_platform_admin ? `Platform administrator: ${action}` : null);

// Load names, draws and holds in one committed snapshot using only spectator projections.
async function publishedCompetition(client: PoolClient, eventId: string) {
  const data = (
    await client.query(
      "select private.public_snapshot($1) || jsonb_build_object('queueHolds', private.public_queue_holds($1)) as snapshot",
      [eventId],
    )
  ).rows[0]?.snapshot;
  if (!data) throw new HttpError(404, "Not found.");
  return data;
}
export async function publicReadyBoard(eventId: string): Promise<ReadyBoard> {
  return withActor(null, null, async (client) => {
    const snapshot = await publishedCompetition(client, eventId);
    return {
      tournament: snapshot.tournament.name,
      matches: readyMatches(snapshot),
    };
  });
}
export async function permission(
  client: PoolClient,
  eventId: string,
  capability: string,
  tableNumber: number | null = null,
) {
  const result = await client.query(
    "select private.can_tournament($1,$2,$3) allowed",
    [eventId, capability, tableNumber],
  );
  if (!result.rows[0]?.allowed) throw new HttpError(404, "Not found.");
}
export async function audit(
  client: PoolClient,
  actor: Identity,
  event: Pick<Tournament, "id" | "organization_id">,
  action: string,
  details: Record<string, unknown> = {},
) {
  await client.query(
    "insert into app.audit_events(actor_id,organization_id,tournament_id,action,reason,details) values($1,$2,$3,$4,current_setting('app.reason',true),$5)",
    [actor.id, event.organization_id, event.id, action, details],
  );
}
// The same request key/hash returns its original acknowledgement; a reused key with changed content fails.
export async function once<T>(
  client: PoolClient,
  actor: Identity,
  requestId: string,
  payload: unknown,
  work: () => Promise<T>,
): Promise<T> {
  const hash = createHash("sha256")
    .update(
      JSON.stringify({
        actor: actor.id,
        real: actor.support?.realActorId ?? null,
        payload,
      }),
    )
    .digest("hex");
  await client.query("select pg_advisory_xact_lock(hashtextextended($1,0))", [
    `${actor.id}:${requestId}`,
  ]);
  const prior = (
    await client.query("select private.receipt_read($1) receipt", [requestId])
  ).rows[0]?.receipt;
  if (prior) {
    if (prior.hash !== hash)
      throw new HttpError(
        409,
        "This request key was already used for different content.",
      );
    return prior.result as T;
  }
  const result = await work();
  await client.query("select private.receipt_write($1,$2,$3)", [
    requestId,
    hash,
    JSON.stringify(result),
  ]);
  return result;
}
export async function lockedEvent(
  client: PoolClient,
  eventId: string,
  revision: number,
) {
  const event = (
    await client.query<Tournament>("select * from private.lock_event($1)", [
      eventId,
    ])
  ).rows[0];
  if (!event?.id) throw new HttpError(404, "Not found.");
  if (event.revision !== revision)
    throw new HttpError(
      412,
      "This tournament changed. Refresh and review before trying again.",
    );
  return event;
}
export async function bump(client: PoolClient, event: Tournament) {
  return Number(
    (
      await client.query("select private.bump_event($1,$2) revision", [
        event.id,
        event.revision,
      ])
    ).rows[0].revision,
  );
}
export async function activeBracket(client: PoolClient, divisionId: string) {
  return (
    await client.query<Bracket>(
      "select * from app.brackets where division_id=$1 and status in ('running','completed')",
      [divisionId],
    )
  ).rows[0];
}
export async function assertRosterOpen(client: PoolClient, divisionId: string) {
  if (
    (
      await client.query("select private.division_locked($1) locked", [
        divisionId,
      ])
    ).rows[0].locked
  )
    throw new HttpError(
      409,
      "Cancel this division's bracket before changing its roster or rules.",
    );
}
export async function eventList(actor: Identity | null, discovery = false) {
  if (!actor || discovery)
    return withActor(
      null,
      null,
      async (client) =>
        (await client.query("select private.public_events() events")).rows[0]
          .events as Tournament[],
    );
  return withIdentity(
    actor,
    readReason(actor, "tournament list"),
    async (client) => {
      if (actor.is_platform_admin)
        await client.query(
          "insert into app.audit_events(actor_id,action,reason) values($1,'platform.tournaments.read',current_setting('app.reason',true))",
          [actor.id],
        );
      // List responses are shared with entrants: enumerate display fields so internal creator/account columns never escape.
      return rows<Tournament>(
        client,
        "select t.id,t.organization_id,t.name,t.description,t.venue,t.starts_at,t.ends_at,t.time_zone,t.registration_closes_at,t.visibility,t.status,t.published_at,t.table_count,t.auto_assign,t.waiver_text,t.waiver_version,t.revision,private.promoter_label(t.id) promoter,private.can_tournament(t.id,'tournament.read') viewer_is_staff,exists(select 1 from app.event_participants p where p.tournament_id=t.id and p.user_id=$1) viewer_has_registration,(select count(*)::int from app.registration_entries e join app.event_participants p on p.id=e.participant_id where e.tournament_id=t.id and p.user_id=$1 and e.status<>'cancelled') viewer_entry_count from app.tournaments t where private.can_tournament(t.id,'tournament.read') or exists(select 1 from app.event_participants p where p.tournament_id=t.id and p.user_id=$1) order by (t.starts_at<now()),case when t.starts_at>=now() then t.starts_at end asc,case when t.starts_at<now() then t.starts_at end desc,t.id limit 100",
        [actor.id],
      );
    },
  );
}
export async function creatablePromoters(actor: Identity) {
  return withIdentity(
    actor,
    readReason(actor, "promoter selection"),
    (client) =>
      rows<{ id: string; name: string }>(
        client,
        "select id,name from app.organizations where private.can_create_tournament(id) order by name",
      ),
  );
}
export async function eventSnapshot(
  eventId: string,
  actor: Identity | null,
  publicOnly = false,
): Promise<EventSnapshot> {
  if (actor)
    return withIdentity(
      actor,
      readReason(actor, "tournament workspace"),
      async (client) => {
        const allowed = (
          await client.query(
            "select private.can_tournament($1,'tournament.read') allowed",
            [eventId],
          )
        ).rows[0].allowed;
        if (allowed && !publicOnly) {
          const tournament = (
            await client.query<Tournament>(
              "select t.*,private.promoter_label(t.id) promoter from app.tournaments t where t.id=$1",
              [eventId],
            )
          ).rows[0];
          if (!tournament) throw new HttpError(404, "Not found.");
          const divisions = await rows<Division>(
            client,
            "select d.*,private.registration_count(d.id) registered from app.divisions d where d.tournament_id=$1 and d.active order by d.name,d.arm",
            [eventId],
          );
          const participants = await rows<Participant>(
            client,
            "select n.id,n.display_name,case when p.id is null then null else p.user_id is not null end account_linked from private.event_names($1) n left join app.event_participants p on p.id=n.id and p.tournament_id=$1",
            [eventId],
          );
          const entries = await rows<Entry>(
            client,
            "select id,participant_id,division_id,status,checked_in,weighed_in from app.registration_entries where tournament_id=$1 order by created_at,id limit 10000",
            [eventId],
          );
          const brackets = await rows<Bracket>(
            client,
            "select id,division_id,version,status,graph,draw,finalized,ruleset_snapshot from app.brackets where tournament_id=$1 and status in ('running','completed') order by version",
            [eventId],
          );
          const tables = await rows<TableCall>(
            client,
            "select id,bracket_id,node_key,table_number,state,p1,p2 from app.table_assignments where tournament_id=$1 order by table_number nulls last",
            [eventId],
          );
          const staff = await rows<EventSnapshot["staff"][number]>(
            client,
            "select * from private.event_staff_labels($1)",
            [eventId],
          );
          const events = await rows<EventUpdate>(
            client,
            "select id,action,payload,revision,created_at from app.competition_events where tournament_id=$1 order by revision desc limit 20",
            [eventId],
          );
          const permissionRows = await rows<{ capability: string }>(
            client,
            "select capability from unnest($2::text[]) capability where private.can_tournament($1,capability)",
            [eventId, [...capabilities]],
          );
          // A table-scoped scorekeeper receives score capability only when actually assigned to that table.
          if (
            !permissionRows.some((row) => row.capability === "match.record") &&
            (
              await client.query(
                "select exists(select 1 from app.table_assignments c where c.tournament_id=$1 and private.can_tournament($1,'match.record',c.table_number)) allowed",
                [eventId],
              )
            ).rows[0].allowed
          )
            permissionRows.push({ capability: "match.record" });
          await audit(client, actor, tournament, "tournament.workspace.read");
          const legacy =
            (
              await client.query(
                "select snapshot from app.legacy_archives where tournament_id=$1",
                [eventId],
              )
            ).rows[0]?.snapshot ?? null;
          return setupSnapshot(client, {
            tournament,
            divisions,
            participants,
            entries,
            brackets,
            tables,
            staff,
            events,
            permissions: permissionRows.map((row) => row.capability),
            legacy,
          });
        }
        if (!publicOnly) {
          const owned = (
            await client.query(
              "select private.owned_registration_snapshot($1) snapshot",
              [eventId],
            )
          ).rows[0]?.snapshot;
          if (owned) return setupSnapshot(client, owned as EventSnapshot);
        }
        return publicSnapshot(client, eventId, actor.id);
      },
    );
  return withActor(null, null, (client) => publicSnapshot(client, eventId));
}
async function publicSnapshot(
  client: PoolClient,
  eventId: string,
  actorId?: string,
): Promise<EventSnapshot> {
  const data = await publishedCompetition(client, eventId);
  const own = actorId
    ? (
        await client.query(
          "select id from app.event_participants where tournament_id=$1 and user_id=$2",
          [eventId, actorId],
        )
      ).rows[0]?.id
    : undefined;
  const entries = own
    ? await rows<Entry>(
        client,
        "select id,participant_id,division_id,status,checked_in,weighed_in from app.registration_entries where tournament_id=$1 and participant_id=$2",
        [eventId, own],
      )
    : [];
  return setupSnapshot(client, {
    ...data,
    // Normalize the public SQL shape from its already-public frozen graph so loss rosters and results can render.
    brackets: data.brackets.map((bracket: Bracket) => ({
      ...bracket,
      draw: bracket.draw ?? bracket.graph.draw,
    })),
    entries,
    ownParticipantId: own,
    staff: [],
    permissions: [],
  });
}

// A separate scoped projection enriches all three view types without widening the original public/owned snapshot functions.
async function setupSnapshot(
  client: PoolClient,
  data: EventSnapshot,
): Promise<EventSnapshot> {
  const setup = (
    await client.query("select private.event_setup_projection($1) setup", [
      data.tournament.id,
    ])
  ).rows[0]?.setup;
  if (!setup) throw new HttpError(404, "Not found.");
  const groups = new Map<string, string>(
    setup.divisions.map((d: { id: string; division_name: string }) => [
      d.id,
      d.division_name,
    ]),
  );
  return {
    ...data,
    tournament: {
      ...data.tournament,
      visibility: setup.visibility,
      published_at: setup.published_at,
      rules_text: setup.rules_text,
      agenda: setup.agenda,
    },
    divisions: data.divisions.map((d) => ({
      ...d,
      division_name: groups.get(d.id) ?? competitionDivision(d),
    })),
    competitionStarted: setup.competitionStarted,
    publicRoster: setup.publicRoster,
  };
}
