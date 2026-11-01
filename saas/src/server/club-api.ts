import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { currentIdentity } from "./identity";
import { HttpError, json } from "./http";
import { withActor } from "./database";
import { uuidSchema } from "../contracts/foundation";
import { photoSchema } from "../contracts/pullers";
import {
  clubWriteSchema,
  clubMembershipSchema,
  clubStatusSchema,
  discoverySearchSchema,
} from "../contracts/clubs";
import {
  discoverClubs,
  clubDetail,
  myClubs,
  writeClub,
  changeClubMembership,
  changeClubStatus,
  clubPhoto,
  saveClubPhoto,
} from "./clubs";
import { configuredAppleMapsToken } from "./apple-maps-token";

export const isClubPath = (path: string[]) =>
  ["clubs", "discovery", "maps"].includes(path[0]);

// The search route is read-only and anonymous; mutation routes require a verified active identity and receipt key.
export async function clubPost(
  path: string[],
  request: Request,
  body: unknown,
) {
  if (path.join("/") === "discovery/search")
    return json(await discoverClubs(discoverySearchSchema.parse(body)));
  if (path[0] !== "clubs") throw new HttpError(404, "Not found.");
  const actor = await currentIdentity();
  if (!actor) throw new HttpError(401, "Sign in required.");
  const key = uuidSchema.parse(request.headers.get("Idempotency-Key"));
  if (path.length === 1)
    return json(await writeClub(actor, null, clubWriteSchema.parse(body), key));
  const id = uuidSchema.parse(path[1]);
  if (path.length === 2)
    return json(await writeClub(actor, id, clubWriteSchema.parse(body), key));
  if (path.length === 3 && path[2] === "memberships")
    return json(
      await changeClubMembership(
        actor,
        id,
        clubMembershipSchema.parse(body),
        key,
      ),
    );
  if (path.length === 3 && path[2] === "status")
    return json(
      await changeClubStatus(actor, id, clubStatusSchema.parse(body), key),
    );
  if (path.length === 3 && path[2] === "photo")
    return json(await saveClubPhoto(actor, id, photoSchema.parse(body), key));
  throw new HttpError(404, "Not found.");
}

export async function clubGet(path: string[], request: Request) {
  if (path.join("/") === "maps/token") {
    let signed;
    try {
      signed = configuredAppleMapsToken();
    } catch {
      throw new HttpError(
        503,
        "The map is unavailable right now. You can still browse clubs in the list.",
      );
    }
    // Public map tokens have only the configured domain/scope. A separate hashed bucket cannot consume sign-in limits.
    const source =
      request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
      "local";
    const bucket = createHash("sha256")
      .update(`apple-maps:${source}`)
      .digest("hex");
    const allowed = await withActor(
      null,
      null,
      async (client) =>
        (
          await client.query(
            "select private.consume_rate_limit($1,120,60) allowed",
            [bucket],
          )
        ).rows[0].allowed,
    );
    if (!allowed)
      throw new HttpError(429, "Map requests are busy. Try again shortly.");
    return json(signed);
  }
  if (path[0] !== "clubs") throw new HttpError(404, "Not found.");
  const actor = await currentIdentity();
  if (path.length === 1) {
    if (!actor) throw new HttpError(401, "Sign in required.");
    return json(
      await myClubs(
        actor,
        new URL(request.url).searchParams.get("view") === "manage",
      ),
    );
  }
  const id = uuidSchema.parse(path[1]);
  if (path.length === 3 && path[2] === "photo") {
    const bytes = await clubPhoto(id, actor);
    if (!bytes) throw new HttpError(404, "Photo unavailable.");
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
      },
    });
  }
  if (path.length !== 2) throw new HttpError(404, "Not found.");
  const detail = await clubDetail(id, actor);
  if (!detail) throw new HttpError(404, "Club unavailable.");
  return json(detail);
}
