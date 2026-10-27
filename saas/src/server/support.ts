import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { configuration } from "./config";
import { realIdentity, withIdentity, type Identity } from "./identity";
import { HttpError } from "./http";

// Sensitive account operations require a recent verified primary sign-in, not a freshly refreshed JWT.
export function requireRecentAdministrator(
  actor: Identity | null,
): asserts actor is Identity {
  if (!actor?.is_platform_admin || actor.support)
    throw new HttpError(404, "Not found.");
  const seconds = Date.now() / 1000 - (actor.authenticatedAt ?? 0);
  if (
    !actor.authSessionId ||
    !Number.isFinite(seconds) ||
    seconds < -60 ||
    seconds > 900
  )
    throw new HttpError(
      401,
      "Please sign out and sign in again before this sensitive action.",
    );
}
export async function startSupport(subject: string, reason: string) {
  const actor = await realIdentity();
  requireRecentAdministrator(actor);
  const jar = await cookies();
  if (jar.has("hub-support"))
    throw new HttpError(409, "End the current support session first.");
  const token = randomBytes(32).toString("base64url"),
    hash = createHash("sha256").update(token).digest("hex");
  await withIdentity(actor, reason, (client) =>
    client.query("select private.start_support($1,$2,$3)", [
      subject,
      actor.authSessionId,
      hash,
    ]),
  );
  // Retain an expired grant's opaque session cookie until explicit exit; stale tabs must not silently regain admin rights.
  jar.set("hub-support", token, {
    httpOnly: true,
    secure: configuration().APP_ORIGIN.startsWith("https:"),
    sameSite: "lax",
    path: "/",
  });
}
export async function endSupport() {
  const jar = await cookies(),
    token = jar.get("hub-support")?.value,
    actor = await realIdentity();
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token) && actor?.authSessionId)
    await withIdentity(actor, "End administrator support session", (client) =>
      client.query("select private.end_support($1,$2)", [
        createHash("sha256").update(token).digest("hex"),
        actor.authSessionId,
      ]),
    );
  jar.delete("hub-support");
}
