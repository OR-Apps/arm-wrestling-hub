import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "../contracts/foundation";
import {
  createTournamentSchema,
  tournamentCommandSchema,
  selfRegistrationSchema,
  supportStartSchema,
  userUpdateSchema,
  membershipSchema,
  capabilities,
  tournamentTrashSchema,
} from "../contracts/tournaments";
import { currentIdentity, withIdentity, type Identity } from "./identity";
import { authRateLimit, HttpError, json } from "./http";
import {
  eventList,
  eventSnapshot,
  publicReadyBoard,
  audit,
  permission,
  readReason,
} from "./tournament-store";
import { createTournament } from "./tournaments";
import { runTournamentCommand } from "./tournament-commands";
import { tournamentTrash, changeTournamentTrash } from "./tournament-trash";
import { selfRegister } from "./registration";
import { searchRegistrationAccounts } from "./registration-accounts";
import { registrationAccountSearchSchema } from "../contracts/registration-workflow";
import {
  requireRecentAdministrator,
  startSupport,
  endSupport,
} from "./support";
import { configuration } from "./config";
import { registrationUrl, registrationQr } from "../domain/registration-qr";
import { correction } from "../domain/bracket";
import type { Bracket, Division } from "../contracts/tournament-view";
import { classWeight, competitionDivision } from "../domain/tournament-classes";
import { withActor } from "./database";
import { csvCell } from "../domain/exports";
import { adminPasswordResetSchema } from "../contracts/password-reset";
import { resetManagedPassword } from "./password-reset";

const needed = (actor: Identity | null) => {
  if (!actor)
    throw new HttpError(
      401,
      "Please sign in again. An expired support session must be ended first.",
    );
  return actor;
};
function requestId(request: Request) {
  return uuidSchema.parse(request.headers.get("Idempotency-Key"));
}
export function isTournamentPath(path: string[]) {
  return [
    "tournaments",
    "public",
    "users",
    "support",
    "memberships",
    "user-lookup",
  ].includes(path[0]);
}

// Thin route adapters parse resource IDs and schemas; transactional services own all operational behavior.
export async function tournamentPost(
  path: string[],
  request: Request,
  body: unknown,
) {
  if (path.join("/") === "support/end") {
    await endSupport();
    return json({ redirect: "/users", message: "Support session ended." });
  }
  const actor = needed(await currentIdentity());
  if (path.join("/") === "support/start") {
    requireRecentAdministrator(actor);
    const input = supportStartSchema.parse(body);
    await startSupport(input.userId, input.reason);
    return json({ redirect: "/dashboard" });
  }
  if (
    path[0] === "tournaments" &&
    path.length === 4 &&
    path[2] === "registration-accounts" &&
    path[3] === "search"
  )
    return json(
      await searchRegistrationAccounts(
        actor,
        uuidSchema.parse(path[1]),
        registrationAccountSearchSchema.parse(body),
      ),
    );
  if (path.join("/") === "users/search") {
    if (!actor.is_platform_admin || actor.support)
      throw new HttpError(404, "Not found.");
    const input = z
      .object({
        search: z.string().max(100),
        offset: z.number().int().min(0).max(100000),
      })
      .strict()
      .parse(body);
    const result = await withIdentity(
      actor,
      "Platform administrator user directory",
      (client) =>
        client.query("select * from private.directory_v2($1,$2)", [
          input.search,
          input.offset,
        ]),
    );
    return json({ users: result.rows, offset: input.offset });
  }
  if (path.join("/") === "user-lookup") {
    const input = z
      .object({
        email: z.email().max(254),
        eventId: uuidSchema.optional(),
        organizationId: uuidSchema.optional(),
      })
      .strict()
      .refine(
        (value) => !!value.eventId !== !!value.organizationId,
        "Choose one scope.",
      )
      .parse(body);
    const result = await withIdentity(
      actor,
      readReason(actor, "staff account lookup"),
      (client) =>
        input.eventId
          ? client.query("select * from private.find_event_user($1,$2)", [
              input.eventId,
              input.email,
            ])
          : client.query("select * from private.find_user($1,$2)", [
              input.organizationId,
              input.email,
            ]),
    );
    return json({ users: result.rows });
  }
  if (
    path[0] === "users" &&
    path.length === 3 &&
    path[2] === "password-reset"
  ) {
    requireRecentAdministrator(actor);
    const subject = uuidSchema.parse(path[1]),
      input = adminPasswordResetSchema.parse(body);
    await authRateLimit(request, "managed-password-reset:" + subject);
    return json(await resetManagedPassword(actor, subject, input));
  }
  if (path[0] === "users" && path.length === 2) {
    requireRecentAdministrator(actor);
    const input = userUpdateSchema.parse(body),
      subject = uuidSchema.parse(path[1]);
    await withIdentity(actor, input.reason, (client) =>
      client.query("select private.manage_user_v2($1,$2,$3,$4,$5)", [
        subject,
        input.displayName,
        input.status,
        input.isPlatformAdmin,
        input.expectedVersion,
      ]),
    );
    return json({
      message:
        "User updated. Existing sessions follow the current activation and role.",
    });
  }
  if (path.join("/") === "memberships") {
    const input = membershipSchema.parse(body);
    if (actor.support && input.role === "owner")
      throw new HttpError(
        403,
        "End support before changing promoter ownership.",
      );
    await withIdentity(actor, input.reason, (client) =>
      client.query("select private.manage_membership($1,$2,$3,$4)", [
        input.organizationId,
        input.userId,
        input.role,
        input.status,
      ]),
    );
    return json({ message: "Promoter role saved." });
  }
  if (path.join("/") === "tournaments")
    return json(
      await createTournament(
        actor,
        createTournamentSchema.parse(body),
        requestId(request),
      ),
      201,
    );
  if (path[0] === "tournaments" && path.length === 3) {
    const eventId = uuidSchema.parse(path[1]);
    if (path[2] === "trash" || path[2] === "restore")
      return json(
        await changeTournamentTrash(
          actor,
          eventId,
          tournamentTrashSchema.parse(body),
          path[2] === "restore",
          requestId(request),
        ),
      );
    if (path[2] === "commands") {
      const input = tournamentCommandSchema.parse(body);
      return json(
        await runTournamentCommand(
          actor,
          eventId,
          input.expectedRevision,
          input.command,
          requestId(request),
        ),
      );
    }
    if (path[2] === "register") {
      const input = selfRegistrationSchema.parse(body);
      return json(
        await selfRegister(
          actor,
          eventId,
          input.expectedRevision,
          input.registration,
          requestId(request),
        ),
        201,
      );
    }
  }
  throw new HttpError(404, "Not found.");
}
async function snapshotResponse(
  eventId: string,
  actor: Identity | null,
  request: Request,
  view: "workspace" | "public" | "ready-matches" = "workspace",
) {
  const publicOnly = view !== "workspace";
  const read = async (client: import("pg").PoolClient) => {
    const row = (
      await client.query(
        "select t.revision,private.can_tournament(t.id,'tournament.read') staff,private.public_event(t.id) published from app.tournaments t where t.id=$1",
        [eventId],
      )
    ).rows[0];
    if (!row || (publicOnly && !row.published))
      throw new HttpError(404, "Not found.");
    // Membership changes need not change an event revision; include current capabilities so the UI cannot cache old authority.
    const authority =
      !publicOnly && row.staff
        ? (
            await client.query(
              "select private.can_tournament($1,capability) allowed from unnest($2::text[]) capability order by capability",
              [eventId, [...capabilities]],
            )
          ).rows
            .map((item) => (item.allowed ? "1" : "0"))
            .join("")
        : "public";
    const scope = view === "ready-matches" ? `ready-matches-${eventId}-` : "";
    return `"${scope}${row.revision}-${authority}-${actor?.id ?? "guest"}-${actor?.support?.id ?? "ordinary"}"`;
  };
  const etag = actor
    ? await withIdentity(actor, readReason(actor, "tournament revision"), read)
    : await withActor(null, null, read);
  if (request.headers.get("If-None-Match") === etag)
    return new NextResponse(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": "private, no-store" },
    });
  const response = json(
    view === "ready-matches"
      ? await publicReadyBoard(eventId)
      : await eventSnapshot(eventId, actor, publicOnly),
  );
  response.headers.set("ETag", etag);
  return response;
}
export async function tournamentGet(path: string[], request: Request) {
  // Always read as a spectator, including when the display is launched by an administrator.
  if (
    path.length === 4 &&
    path[0] === "public" &&
    path[1] === "tournaments" &&
    path[3] === "ready-matches"
  )
    return snapshotResponse(
      uuidSchema.parse(path[2]),
      null,
      request,
      "ready-matches",
    );
  const url = new URL(request.url),
    actor = await currentIdentity();
  if (path.join("/") === "public/tournaments")
    return json(await eventList(null, true));
  if (path[0] === "public" && path[1] === "tournaments" && path.length === 3)
    return snapshotResponse(
      uuidSchema.parse(path[2]),
      actor,
      request,
      "public",
    );
  if (path.join("/") === "tournaments")
    return json(await eventList(needed(actor)));
  if (path.join("/") === "tournaments/trash")
    return json(await tournamentTrash(needed(actor)));
  if (path.join("/") === "users") {
    const administrator = needed(actor);
    if (!administrator.is_platform_admin || administrator.support)
      throw new HttpError(404, "Not found.");
    const search = z
        .string()
        .max(100)
        .parse(url.searchParams.get("q") ?? ""),
      offset = z.coerce
        .number()
        .int()
        .min(0)
        .max(100000)
        .parse(url.searchParams.get("offset") ?? 0);
    const result = await withIdentity(
      administrator,
      "Platform administrator user directory",
      (client) =>
        client.query("select * from private.directory_v2($1,$2)", [
          search,
          offset,
        ]),
    );
    return json({ users: result.rows, offset });
  }
  if (path[0] === "tournaments" && path.length >= 2) {
    const user = needed(actor),
      eventId = uuidSchema.parse(path[1]);
    if (path.length === 2) return snapshotResponse(eventId, user, request);
    if (path.length === 4 && path[2] === "participants") {
      const participantId = uuidSchema.parse(path[3]);
      const result = await withIdentity(
        user,
        readReason(user, "private registration details"),
        async (client) => {
          const person = (
            await client.query(
              "select id,display_name from app.event_participants where id=$1 and tournament_id=$2",
              [participantId, eventId],
            )
          ).rows[0];
          if (!person) throw new HttpError(404, "Not found.");
          const details = (
            await client.query(
              "select birth_date::text,weight,weight_unit,category,guardian_name,guardian_confirmed,waiver_version from app.participant_private where participant_id=$1 and tournament_id=$2",
              [participantId, eventId],
            )
          ).rows[0];
          const event = (
            await client.query("select * from app.tournaments where id=$1", [
              eventId,
            ])
          ).rows[0];
          await audit(client, user, event, "registration.private.read", {
            participantId,
          });
          return { person, details };
        },
      );
      return json(result);
    }
    if (
      path.length === 3 &&
      ["registration-share", "qr.svg"].includes(path[2])
    ) {
      const share = await withIdentity(
        user,
        readReason(user, "registration sharing"),
        async (client) => {
          await permission(client, eventId, "registration.share");
          const snapshot = (
            await client.query("select private.public_snapshot($1) snapshot", [
              eventId,
            ])
          ).rows[0]?.snapshot;
          if (!snapshot)
            throw new HttpError(
              409,
              "Publish this tournament as public or unlisted to share its registration link and QR code.",
            );
          const event = (
            await client.query("select * from app.tournaments where id=$1", [
              eventId,
            ])
          ).rows[0];
          await audit(client, user, event, "registration.share.read");
          return {
            ...registrationQr(
              registrationUrl(configuration().APP_ORIGIN, eventId),
            ),
            tournament: snapshot.tournament,
          };
        },
      );
      if (path[2] === "qr.svg")
        return new NextResponse(share.svg, {
          headers: {
            "Content-Type": "image/svg+xml",
            "Content-Disposition":
              'attachment; filename="tournament-registration.svg"',
            "Cache-Control": "private, no-store",
          },
        });
      return json(share);
    }
    if (path.length === 3 && path[2] === "correction") {
      const result = await withIdentity(
        user,
        readReason(user, "correction impact preview"),
        async (client) => {
          await permission(client, eventId, "match.correct");
          const bracketId = uuidSchema.parse(url.searchParams.get("bracket")),
            nodeKey = z.string().max(50).parse(url.searchParams.get("match"));
          const item = (
            await client.query<Bracket>(
              "select * from app.brackets where id=$1 and tournament_id=$2 and status in ('running','completed')",
              [bracketId, eventId],
            )
          ).rows[0];
          if (!item) throw new HttpError(404, "Not found.");
          const change = correction(item.graph, nodeKey),
            event = (
              await client.query("select * from app.tournaments where id=$1", [
                eventId,
              ])
            ).rows[0];
          await audit(client, user, event, "match.undo.preview", {
            bracketId,
            nodeKey,
            invalidated: change.invalidated,
          });
          return {
            revision: event.revision,
            invalidated: change.invalidated,
            affected: change.affected,
          };
        },
      );
      return json(result);
    }
    if (path.length === 3 && path[2] === "export") {
      const format = z
        .enum(["csv", "json"])
        .parse(url.searchParams.get("format") ?? "json");
      const snapshot = await withIdentity(
        user,
        readReason(user, "tournament export"),
        async (client) => {
          await permission(client, eventId, "tournament.export");
          const data = (
            await client.query("select private.export_event($1) snapshot", [
              eventId,
            ])
          ).rows[0]?.snapshot;
          if (!data) throw new HttpError(404, "Not found.");
          const event = (
            await client.query("select * from app.tournaments where id=$1", [
              eventId,
            ])
          ).rows[0];
          await audit(client, user, event, "tournament.export", { format });
          return data;
        },
      );
      if (format === "json")
        return new NextResponse(JSON.stringify(snapshot, null, 2), {
          headers: {
            "Content-Type": "application/json",
            "Content-Disposition": 'attachment; filename="tournament.json"',
            "Cache-Control": "private, no-store",
          },
        });
      const people = new Map<string, string>(
        snapshot.participants.map((p: { id: string; display_name: string }) => [
          p.id,
          p.display_name,
        ]),
      );
      const divisions = new Map<string, Division>(
        snapshot.divisions.map((d: Division) => [d.id, d]),
      );
      const content = [
        [
          "Participant ID",
          "Competitor",
          "Division",
          "Arm",
          "Weight class",
          "Class",
          "Status",
          "Checked in",
          "Weighed in",
        ],
        ...snapshot.entries.map(
          (e: {
            participant_id: string;
            division_id: string;
            status: string;
            checked_in: boolean;
            weighed_in: boolean;
          }) => [
            e.participant_id,
            people.get(e.participant_id),
            divisions.has(e.division_id)
              ? competitionDivision(divisions.get(e.division_id)!)
              : "",
            divisions.get(e.division_id)?.arm,
            divisions.has(e.division_id)
              ? classWeight(divisions.get(e.division_id)!)
              : "",
            divisions.get(e.division_id)?.name,
            e.status,
            e.checked_in,
            e.weighed_in,
          ],
        ),
      ]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n");
      return new NextResponse(content, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tournament-roster.csv"',
          "Cache-Control": "private, no-store",
        },
      });
    }
  }
  throw new HttpError(404, "Not found.");
}
