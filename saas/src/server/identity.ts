import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { authClient } from "./supabase";
import { withActor, rows } from "./database";
import { isConfigured } from "./config";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import type { Identity } from "./actor-context";
export { withIdentity, type Identity } from "./actor-context";

// Provider verification and current database activation/role checks precede every private request.
export const realIdentity = cache(async (): Promise<Identity | null> => {
  if (!isConfigured()) return null;
  const auth = await authClient();
  const { data, error } = await auth.auth.getUser();
  if (error || !data.user || !data.user.email_confirmed_at) return null;
  const profiles = await withActor(data.user.id, null, (client) =>
    rows<Omit<Identity, "email">>(
      client,
      "select id,display_name,is_platform_admin,status from app.users where id=$1",
      [data.user.id],
    ),
  );
  if (!profiles[0]) return null;
  const verified = await auth.auth.getClaims();
  if (verified.error || verified.data?.claims.sub !== data.user.id) return null;
  const claims = verified.data.claims;
  if (typeof claims.session_id !== "string") return null;
  const live = await withActor(data.user.id, null, (client) =>
    client.query("select private.valid_auth_session($1,$2) valid", [
      data.user.id,
      claims.session_id,
    ]),
  );
  if (!live.rows[0]?.valid) return null;
  const methods = Array.isArray(claims.amr)
    ? (claims.amr as { method: string; timestamp: number }[])
    : [];
  const authenticatedAt = Math.max(
    0,
    ...methods
      .filter((item) =>
        ["password", "oauth", "otp", "magiclink"].includes(item.method),
      )
      .map((item) => item.timestamp),
  );
  return {
    ...profiles[0],
    email: data.user.email ?? "",
    authSessionId:
      typeof claims.session_id === "string" ? claims.session_id : undefined,
    authenticatedAt,
  };
});

// Effective identity comes from a live, hashed, session-bound support grant, never a user ID in a cookie.
export const currentIdentity = cache(async (): Promise<Identity | null> => {
  const real = await realIdentity();
  if (!real) return null;
  const token = (await cookies()).get("hub-support")?.value;
  if (!token) return real;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || !real.authSessionId) return null;
  const result = await withActor(real.id, null, (client) =>
    client.query("select * from private.resolve_support($1,$2)", [
      createHash("sha256").update(token).digest("hex"),
      real.authSessionId,
    ]),
  );
  const subject = result.rows[0];
  if (!subject) return null; // Expired/revoked support cookies never silently regain administrator authority.
  return {
    id: subject.id,
    display_name: subject.display_name,
    email: subject.email,
    status: subject.status,
    is_platform_admin: false,
    authSessionId: real.authSessionId,
    authenticatedAt: real.authenticatedAt,
    support: {
      id: subject.support_id,
      realActorId: real.id,
      realActorName: real.display_name,
      expiresAt: new Date(subject.expires_at).toISOString(),
      reason: subject.reason,
    },
  };
});

export async function requireIdentity() {
  const actor = await currentIdentity();
  if (!actor) redirect("/sign-in");
  return actor;
}
