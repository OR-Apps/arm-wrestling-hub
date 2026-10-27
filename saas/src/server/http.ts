import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { configuration } from "./config";
import { withActor, rows } from "./database";
import { currentIdentity } from "./identity";
import { HttpError } from "./http-errors";
export { HttpError } from "./http-errors";

// Cookie-authenticated mutations require the configured origin, not a caller-controlled Host header.
export async function requestBody(request: Request): Promise<unknown> {
  if (
    request.headers.get("origin") !== new URL(configuration().APP_ORIGIN).origin
  )
    throw new HttpError(403, "This request could not be verified.");
  const actingUser = request.headers.get("X-Acting-User"),
    supportSession = request.headers.get("X-Support-Session");
  if (
    (actingUser || supportSession) &&
    !/(?:\/support\/end|\/auth\/sign-out)$/.test(new URL(request.url).pathname)
  ) {
    const actor = await currentIdentity();
    if (
      !actor ||
      actor.id !== actingUser ||
      (actor.support?.id ?? "") !== (supportSession ?? "")
    )
      throw new HttpError(
        409,
        "Your account or support session changed. Reload before continuing.",
      );
  }
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new HttpError(415, "Send a JSON request.");
  if (Number(request.headers.get("content-length") || 0) > 32768)
    throw new HttpError(413, "Request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Request body is missing.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    size += item.value.length;
    if (size > 32768) {
      await reader.cancel();
      throw new HttpError(413, "Request is too large.");
    }
    chunks.push(item.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request is not valid JSON.");
  }
}
export function json(value: unknown, status = 200) {
  return NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
// Hash limiter keys instead of storing raw contact addresses or network identifiers.
export async function authRateLimit(request: Request, account: string) {
  const source =
    request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "local";
  for (const [kind, value, maximum] of [
    ["source", source, 100],
    ["account", account, 12],
  ] as const) {
    const key = createHash("sha256").update(`${kind}:${value}`).digest("hex");
    const result = await withActor(null, null, (client) =>
      rows<{ allowed: boolean }>(
        client,
        "select private.consume_rate_limit($1,$2,900) as allowed",
        [key, maximum],
      ),
    );
    if (!result[0]?.allowed)
      throw new HttpError(429, "Too many attempts. Please try again later.");
  }
}
