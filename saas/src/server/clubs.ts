import "server-only";
import type { z } from "zod";
import type { PoolClient } from "pg";
import { withActor } from "./database";
import { withIdentity, type Identity } from "./actor-context";
import { once, readReason } from "./tournament-store";
import { normalizePhoto } from "./pullers";
import { HttpError } from "./http-errors";
import type {
  clubWriteSchema,
  clubMembershipSchema,
  clubStatusSchema,
  discoverySearchSchema,
  ClubDetail,
  DiscoveryResults,
  MyClubSummary,
} from "../contracts/clubs";
import type { photoSchema } from "../contracts/pullers";

// Known club failures are safe UI guidance; driver/schema/provider diagnostics never reach the response.
async function clubOperation<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const failure = error as { code?: string; message?: string };
    const failures: Record<string, [number, string]> = {
      club_request_limit: [429, "Join request limit reached. Try again later."],
      club_creation_limit: [
        429,
        "Club creation limit reached. Try again later.",
      ],
      confirm_public_venue: [
        400,
        "Confirm the exact public practice location.",
      ],
      confirm_public_membership: [
        400,
        "Confirm the public club membership notice.",
      ],
      club_confirmation: [400, "Type the exact club name before archiving it."],
      last_club_owner: [409, "Transfer ownership to an active member first."],
      membership_state_conflict: [
        409,
        "This membership changed. Reload and review it.",
      ],
      membership_exists: [
        409,
        "You already belong to this club or have a pending request.",
      ],
      club_not_open: [409, "This club is not accepting requests right now."],
      club_state_conflict: [
        409,
        "This club's status changed. Reload and review it.",
      ],
      invalid_club_location: [
        400,
        "Review the public and private practice locations.",
      ],
    };
    const known = failures[failure.message ?? ""];
    if (known && ["23514", "23505"].includes(failure.code ?? ""))
      throw new HttpError(...known);
    throw error;
  }
}

// This path is intentionally anonymous for every caller: all map/list results use the same minimal public projection.
export function discoverClubs(query: z.infer<typeof discoverySearchSchema>) {
  return withActor(null, null, async (client) => {
    await client.query("set local statement_timeout='4000ms'");
    const result = (
      await client.query("select private.discover_clubs($1) data", [
        JSON.stringify(query),
      ])
    ).rows[0].data as DiscoveryResults;
    if (query.center && result.clubs.length) {
      // Page distances use the same public geography and spheroid as SQL ordering, including pages outside the bounded marker set.
      const distances = await client.query<{ id: string; meters: number }>(
        "select id,gis.st_distance(public_location,gis.st_setsrid(gis.st_makepoint($2,$3),4326)::gis.geography) meters from app.clubs where id=any($1::uuid[])",
        [
          result.clubs.map((club) => club.id),
          query.center.longitude,
          query.center.latitude,
        ],
      );
      const byId = new Map(distances.rows.map((row) => [row.id, row.meters]));
      result.clubs = result.clubs.map((club) => ({
        ...club,
        distanceMeters: byId.get(club.id) ?? null,
      }));
    }
    return result;
  });
}

function clubContext<T>(
  actor: Identity | null,
  work: (client: PoolClient) => Promise<T>,
) {
  return actor
    ? withIdentity(actor, readReason(actor, "club access"), work)
    : withActor(null, null, work);
}

// The SQL projection rechecks approved membership and current authority before including any private venue fields.
export function clubDetail(id: string, actor: Identity | null) {
  return clubContext(
    actor,
    async (client) =>
      (await client.query("select private.club_detail($1) data", [id])).rows[0]
        .data as ClubDetail | null,
  );
}

// Administration lists follow effective actor grants, not the real support administrator's platform role.
export function myClubs(actor: Identity, managed = false) {
  return withIdentity(
    actor,
    readReason(actor, "club memberships and management"),
    async (client) =>
      (
        await client.query(
          managed
            ? "select private.managed_clubs() data"
            : "select private.my_clubs() data",
        )
      ).rows[0].data as MyClubSummary[],
  );
}

// All writes retain the project's global receipt/actor protocol, then enter SQL's club lock/revision boundary.
export function writeClub(
  actor: Identity,
  id: string | null,
  input: z.infer<typeof clubWriteSchema>,
  requestId: string,
) {
  if ((id === null) !== (input.expectedRevision === 0))
    throw new HttpError(400, "Review the club revision before saving.");
  return clubOperation(() =>
    withIdentity(actor, readReason(actor, "create or edit club"), (client) =>
      once(
        client,
        actor,
        requestId,
        { scope: "club.write", id, input },
        async () => {
          const data = (
            await client.query("select private.write_club($1,$2) data", [
              id,
              JSON.stringify(input),
            ])
          ).rows[0].data as { id: string; revision: number };
          return {
            ...data,
            message: id ? "Club saved." : "Club published.",
            redirect: `/clubs/${data.id}`,
          };
        },
      ),
    ),
  );
}

export function changeClubMembership(
  actor: Identity,
  id: string,
  input: z.infer<typeof clubMembershipSchema>,
  requestId: string,
) {
  return clubOperation(() =>
    withIdentity(
      actor,
      readReason(actor, `club membership ${input.action}`),
      (client) =>
        once(
          client,
          actor,
          requestId,
          { scope: "club.membership", id, input },
          async () => {
            const data = (
              await client.query(
                "select private.club_membership_command($1,$2) data",
                [id, JSON.stringify(input)],
              )
            ).rows[0].data as { revision: number; membershipId: string };
            return {
              ...data,
              message:
                input.action === "request"
                  ? "Join request sent to the club managers."
                  : "Club membership updated.",
            };
          },
        ),
    ),
  );
}

export function changeClubStatus(
  actor: Identity,
  id: string,
  input: z.infer<typeof clubStatusSchema>,
  requestId: string,
) {
  return clubOperation(() =>
    withIdentity(actor, readReason(actor, `club ${input.action}`), (client) =>
      once(
        client,
        actor,
        requestId,
        { scope: "club.status", id, input },
        async () => {
          const data = (
            await client.query(
              "select private.club_status_command($1,$2) data",
              [id, JSON.stringify(input)],
            )
          ).rows[0].data as { revision: number };
          return {
            ...data,
            message:
              input.action === "archive"
                ? "Club archived. Membership records are retained."
                : input.action === "restore"
                  ? "Club restored as a draft. Publish it when ready."
                  : "Club status updated.",
          };
        },
      ),
    ),
  );
}

export function clubPhoto(id: string, actor: Identity | null) {
  return clubContext(
    actor,
    async (client) =>
      (await client.query("select private.club_photo($1) bytes", [id])).rows[0]
        .bytes as Buffer | null,
  );
}

// Reuse the existing bounded raster decoder and metadata-stripping encoder; photos never come from arbitrary remote URLs.
export async function saveClubPhoto(
  actor: Identity,
  id: string,
  input: z.infer<typeof photoSchema>,
  requestId: string,
) {
  const bytes = await normalizePhoto(input.data);
  return clubOperation(() =>
    withIdentity(actor, readReason(actor, "club photo update"), (client) =>
      once(
        client,
        actor,
        requestId,
        { scope: "club.photo", id, input },
        async () => ({
          revision: (
            await client.query(
              "select private.save_club_photo($1,$2,$3) revision",
              [id, bytes, input.expectedRevision],
            )
          ).rows[0].revision as number,
          message: "Club photo saved.",
        }),
      ),
    ),
  );
}
