import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { configuration } from "./config";
import { withActor } from "./database";
import { realIdentity, withIdentity, type Identity } from "./identity";
import { authClient } from "./supabase";
import { HttpError } from "./http-errors";
import { requireRecentAdministrator } from "./support";
import type { z } from "zod";
import type { adminPasswordResetSchema } from "../contracts/password-reset";

const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
// Auth receives only the configured project URL and publishable key from the web server.
function providerPost(
  path: string,
  body: object,
  headers: Record<string, string> = {},
) {
  const config = configuration();
  return fetch(config.SUPABASE_URL + path, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: {
      apikey: config.SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
}

export async function resetManagedPassword(
  actor: Identity,
  subject: string,
  input: z.infer<typeof adminPasswordResetSchema>,
) {
  requireRecentAdministrator(actor);
  if (input.method === "direct" && input.reason.includes(input.password))
    throw new HttpError(400, "Keep the new password out of the audit reason.");
  const ticket = randomBytes(32).toString("hex");
  const verifier =
    input.method === "email" ? randomBytes(48).toString("base64url") : null;
  const email = await withIdentity(
    actor,
    input.reason,
    async (db) =>
      (
        await db.query(
          "select private.begin_password_reset($1,$2,$3,$4,$5) as email",
          [
            subject,
            input.expectedVersion,
            actor.authSessionId,
            digest(ticket),
            verifier,
          ],
        )
      ).rows[0].email as string,
  );
  let response: Response;
  try {
    if (input.method === "direct") {
      response = await providerPost(
        "/functions/v1/admin-password-reset",
        { password: input.password },
        { "X-Reset-Ticket": ticket },
      );
    } else {
      // PKCE is initiated on the server so the recipient can open the email on a different device.
      const redirect = new URL("/auth/callback", configuration().APP_ORIGIN);
      redirect.searchParams.set("reset", ticket);
      response = await providerPost(
        "/auth/v1/recover?redirect_to=" + encodeURIComponent(redirect.href),
        {
          email,
          code_challenge: createHash("sha256")
            .update(verifier!)
            .digest("base64url"),
          code_challenge_method: "s256",
        },
      );
    }
  } catch {
    throw new HttpError(
      503,
      "The authentication service did not confirm the request. Check the account before retrying.",
    );
  }
  if (!response.ok) {
    if (response.status === 429)
      throw new HttpError(
        429,
        "Too many reset requests. Please wait before trying again.",
      );
    throw new HttpError(
      503,
      input.method === "email"
        ? "The reset email could not be sent. Check the Auth email service."
        : "The authentication service could not set the password.",
    );
  }
  await withIdentity(actor, input.reason, (db) =>
    db.query(
      "insert into app.audit_events(actor_id,action,reason,details) values($1,$2,$3,$4)",
      [
        actor.id,
        input.method === "email"
          ? "platform.password.email.accepted"
          : "platform.password.set.completed",
        input.reason,
        JSON.stringify({ subject }),
      ],
    ),
  );
  return {
    message:
      input.method === "email"
        ? "Reset email requested. Ask the user to check their inbox."
        : "New password set.",
  };
}

// Install a recipient session only after Auth validates the code and returns the intended user.
export async function completeManagedRecovery(ticket: string, code: string) {
  if (!/^[0-9a-f]{64}$/.test(ticket) || !code || code.length > 1024)
    return false;
  const handoff = await withActor(
    null,
    null,
    async (db) =>
      (
        await db.query("select * from private.claim_email_password_reset($1)", [
          digest(ticket),
        ])
      ).rows[0],
  );
  if (!handoff) return false;
  // Following a different account's email link must never replace an existing operator session.
  const signedIn = await realIdentity();
  if (signedIn && signedIn.id !== handoff.subject) return false;
  const response = await providerPost("/auth/v1/token?grant_type=pkce", {
    auth_code: code,
    code_verifier: handoff.verifier,
  });
  if (!response.ok) return false;
  const result = await response.json();
  if (
    result.user?.id !== handoff.subject ||
    !result.access_token ||
    !result.refresh_token
  )
    return false;
  const auth = await authClient();
  const { error } = await auth.auth.setSession({
    access_token: result.access_token,
    refresh_token: result.refresh_token,
  });
  return !error;
}
