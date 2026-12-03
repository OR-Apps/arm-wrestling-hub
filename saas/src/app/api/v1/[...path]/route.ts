import { z } from "zod";
import {
  ownBirthDate,
  setBirthDate,
  collectBirthDate,
} from "@/server/private-profile";
import { authClient } from "@/server/supabase";
import { configuration } from "@/server/config";
import { currentIdentity, withIdentity } from "@/server/identity";
import { cookies } from "next/headers";
import {
  isTournamentPath,
  tournamentGet,
  tournamentPost,
} from "@/server/tournament-api";
import { apiError } from "@/server/api-errors";
import { endSupport } from "@/server/support";
import { promoterPost, promoterGet } from "@/server/promoter-api";
import { roadmapPost, roadmapGet } from "@/server/roadmap-api";
import { pullerPost, pullerGet } from "@/server/puller-api";
import { HttpError, authRateLimit, json, requestBody } from "@/server/http";
import {
  signInSchema,
  signUpSchema,
  emailSchema,
  passwordSchema,
  profileSchema,
  applicationSchema,
  reviewSchema,
  organizationSchema,
  uuidSchema,
  authDestination,
} from "@/contracts/foundation";

// One thin HTTP adapter delegates identity and transaction boundaries to shared server modules.
export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const path = (await context.params).path;
    let body = await requestBody(request);
    if (["pullers", "challenges", "affiliations"].includes(path[0]))
      return await pullerPost(path, request, body);
    if (path[0] === "roadmap") return await roadmapPost(path, request, body);
    if (path[0] === "promoters") return await promoterPost(path, request, body);
    if (isTournamentPath(path))
      return await tournamentPost(path, request, body);
    const jar = await cookies();
    if (
      jar.has("hub-support") &&
      path.join("/") !== "auth/sign-out" &&
      (path[0] === "auth" || path[0] === "profile")
    )
      throw new HttpError(
        403,
        "End support before changing account, contact or password settings.",
      );
    let destination = "/dashboard";
    if (
      path[0] === "auth" &&
      body &&
      typeof body === "object" &&
      "next" in body
    ) {
      const { next, ...rest } = body as Record<string, unknown>;
      destination = authDestination(typeof next === "string" ? next : null);
      body = rest;
      if (destination !== "/dashboard")
        jar.set("hub-return", destination, {
          httpOnly: true,
          secure: configuration().APP_ORIGIN.startsWith("https:"),
          sameSite: "lax",
          path: "/",
          maxAge: 3600,
        });
    }
    const auth = await authClient();
    const origin = configuration().APP_ORIGIN;
    if (path.join("/") === "auth/sign-in") {
      const input = signInSchema.parse(body);
      await authRateLimit(request, input.email);
      const { error } = await auth.auth.signInWithPassword(input);
      if (error)
        throw new HttpError(
          401,
          "Unable to sign in. Check your email and password.",
        );
      const actor = await currentIdentity();
      if (!actor) {
        await auth.auth.signOut();
        throw new HttpError(403, "This account is not active.");
      }
      jar.delete("hub-return");
      return json({ redirect: destination });
    }
    if (path.join("/") === "auth/sign-up") {
      const input = signUpSchema.parse(body);
      await authRateLimit(request, input.email);
      const { data, error } = await auth.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            display_name: input.displayName,
            puller_profile: {
              nickname: input.nickname ?? "",
              state: input.state ?? "",
              country: input.country ?? "US",
            },
          },
          emailRedirectTo: `${origin}/auth/callback${destination === "/dashboard" ? "" : `?next=${encodeURIComponent(destination)}`}`,
        },
      });
      if (
        error &&
        !["user_already_exists", "email_exists"].includes(error.code ?? "")
      )
        throw new HttpError(
          400,
          "Unable to create an account right now. Please try again later.",
        );
      // An authenticated signup can store its own optional contact; duplicate responses never authorize a write.
      if (data.user && data.session) {
        const actor = await currentIdentity();
        if (!actor || actor.id !== data.user.id || actor.status !== "active") {
          await auth.auth.signOut();
          throw new HttpError(403, "This account is not active.");
        }
        if (input.cellNumber)
          await withIdentity(actor, null, (client) =>
            client.query("select private.collect_signup_contact($1,$2)", [
              actor.id,
              input.cellNumber,
            ]),
          );
        if (input.birthDate)
          await withIdentity(actor, null, (client) =>
            collectBirthDate(client, actor, input.birthDate!),
          );
        jar.delete("hub-return");
        return json({ redirect: destination });
      }
      // Retain a safe fallback if an operator later restores confirmation before the UI is updated.
      return json({
        message:
          "If you already have an account, sign in or reset your password. Otherwise, check your email for any required account steps.",
      });
    }
    if (path.join("/") === "auth/recover") {
      const input = z.object({ email: emailSchema }).strict().parse(body);
      await authRateLimit(request, input.email);
      await auth.auth.resetPasswordForEmail(input.email, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
      return json({
        message:
          "If an account exists, a password-reset link will arrive by email.",
      });
    }
    if (path.join("/") === "auth/social") {
      const input = z
        .object({ provider: z.enum(["google", "facebook", "azure"]) })
        .strict()
        .parse(body);
      if (!configuration().AUTH_PROVIDERS.split(",").includes(input.provider))
        throw new HttpError(400, "This sign-in option is not available yet.");
      const { data, error } = await auth.auth.signInWithOAuth({
        provider: input.provider,
        options: {
          redirectTo: `${origin}/auth/callback${destination === "/dashboard" ? "" : `?next=${encodeURIComponent(destination)}`}`,
          scopes: input.provider === "azure" ? "email" : undefined,
        },
      });
      if (error || !data.url)
        throw new HttpError(400, "Unable to start social sign-in.");
      return json({ redirect: data.url });
    }
    if (path.join("/") === "auth/sign-out") {
      await endSupport();
      await auth.auth.signOut();
      return json({ redirect: "/sign-in" });
    }
    const actor = await currentIdentity();
    if (!actor) throw new HttpError(401, "Please sign in again.");
    if (path.join("/") === "profile/password-recovery") {
      // Only the verified account can receive this link; the form supplies no recipient.
      z.object({}).strict().parse(body);
      await authRateLimit(request, actor.email);
      const { error } = await auth.auth.resetPasswordForEmail(actor.email, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });
      if (error)
        throw new HttpError(
          error.status === 429 ? 429 : 503,
          "Unable to request a reset email right now. Please try again later.",
        );
      return json({ message: "Reset link requested. Check your email." });
    }
    if (path.join("/") === "auth/password") {
      const input = z.object({ password: passwordSchema }).strict().parse(body);
      const { error } = await auth.auth.updateUser({
        password: input.password,
      });
      if (error)
        throw new HttpError(
          400,
          "Unable to change your password. Open a new recovery link or sign in again.",
        );
      return json({
        message: "Your password has been changed.",
        redirect: "/dashboard",
      });
    }
    if (path.join("/") === "profile") {
      const input = profileSchema.parse(body);
      await withIdentity(actor, null, async (client) => {
        if (input.birthDate !== undefined)
          await setBirthDate(client, actor, input.birthDate);
        await client.query("update app.users set display_name=$1 where id=$2", [
          input.displayName,
          actor.id,
        ]);
        if (input.cellNumber)
          await client.query(
            "insert into app.user_private_contacts(user_id,cell_number) values($1,$2) on conflict(user_id) do update set cell_number=excluded.cell_number,updated_at=now()",
            [actor.id, input.cellNumber],
          );
        await client.query(
          "insert into app.audit_events(actor_id,action) values($1,'profile.updated')",
          [actor.id],
        );
      });
      return json({ message: "Profile saved." });
    }
    if (path.join("/") === "promoter-applications") {
      const input = applicationSchema.parse(body);
      await withIdentity(actor, null, async (client) => {
        await client.query(
          "insert into app.promoter_applications(applicant_id,organization_name,description) values($1,$2,$3)",
          [actor.id, input.organizationName, input.description],
        );
        await client.query(
          "insert into app.audit_events(actor_id,action) values($1,'application.submitted')",
          [actor.id],
        );
      });
      return json({ message: "Application submitted for review." }, 201);
    }
    if (
      path[0] === "promoter-applications" &&
      path.length === 3 &&
      path[2] === "review"
    ) {
      if (!actor.is_platform_admin) throw new HttpError(404, "Not found.");
      const id = uuidSchema.parse(path[1]),
        input = reviewSchema.parse(body);
      await withIdentity(actor, input.reason, (client) =>
        client.query("select private.review_application($1,$2)", [
          id,
          input.approve,
        ]),
      );
      return json({
        message: input.approve
          ? "Application approved and promoter workspace created."
          : "Application declined.",
      });
    }
    if (path[0] === "organizations" && path.length === 2) {
      if (!actor.is_platform_admin) throw new HttpError(404, "Not found.");
      const id = uuidSchema.parse(path[1]),
        input = organizationSchema.parse(body);
      await withIdentity(actor, input.reason, async (client) => {
        const result = await client.query(
          "update app.organizations set name=$1,status=$2 where id=$3 returning id",
          [input.name, input.status, id],
        );
        if (!result.rowCount) throw new HttpError(404, "Not found.");
        await client.query(
          "insert into app.audit_events(actor_id,organization_id,action,reason) values($1,$2,'organization.updated',$3)",
          [actor.id, id, input.reason],
        );
      });
      return json({ message: "Promoter updated." });
    }
    throw new HttpError(404, "Not found.");
  } catch (error) {
    if (
      ["pullers", "challenges", "affiliations"].includes(
        (await context.params).path[0],
      )
    )
      return apiError(error);
    if ((await context.params).path[0] === "roadmap") return apiError(error);
    if (
      isTournamentPath((await context.params).path) ||
      (await context.params).path[0] === "promoters"
    )
      return apiError(error);
    if (error instanceof z.ZodError)
      return json(
        { error: error.issues[0]?.message ?? "Check the form fields." },
        400,
      );
    if (error instanceof HttpError)
      return json({ error: error.message }, error.status);
    const code = (error as { code?: string }).code;
    if (code === "23505")
      return json(
        { error: "A matching pending application already exists." },
        409,
      );
    if (code === "P0002") return json({ error: "Not found." }, 404);
    // Never log request bodies, SDK errors or database URLs containing private information.
    console.error("request_failed", { code: code ?? "internal" });
    return json(
      { error: "Unable to complete this request. Please try again." },
      500,
    );
  }
}

// The account projection intentionally excludes phone numbers from general identity responses.
export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const path = (await context.params).path.join("/");
  if (["pullers", "challenges", "affiliations"].includes(path.split("/")[0])) {
    try {
      return await pullerGet(path.split("/"));
    } catch (error) {
      return apiError(error);
    }
  }
  if (path.split("/")[0] === "roadmap") {
    try {
      return await roadmapGet(path.split("/"));
    } catch (error) {
      return apiError(error);
    }
  }
  if (path.split("/")[0] === "promoters") {
    try {
      return await promoterGet(path.split("/"));
    } catch (error) {
      return apiError(error);
    }
  }
  if (isTournamentPath(path.split("/"))) {
    try {
      return await tournamentGet(path.split("/"), _request);
    } catch (error) {
      return apiError(error);
    }
  }
  if (path === "profile") {
    try {
      const actor = await currentIdentity();
      if (!actor) throw new HttpError(401, "Sign in required.");
      // Support may test tournament operations but cannot read reusable private account settings.
      if ((await cookies()).has("hub-support") || actor.support)
        throw new HttpError(
          403,
          "End support before accessing private account details.",
        );
      return json({ birthDate: await ownBirthDate(actor) });
    } catch (error) {
      return apiError(error);
    }
  }
  if (path !== "me") return json({ error: "Not found." }, 404);
  const actor = await currentIdentity();
  if (!actor) return json({ error: "Sign in required." }, 401);
  return json({
    id: actor.id,
    displayName: actor.display_name,
    isPlatformAdmin: actor.is_platform_admin,
  });
}
