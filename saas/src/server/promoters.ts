import "server-only";
import { createHash } from "node:crypto";
import type { z } from "zod";
import { withActor } from "./database";
import { withIdentity, type Identity } from "./actor-context";
import { HttpError } from "./http-errors";
import { once, readReason } from "./tournament-store";
import type {
  promoterProfileSchema,
  promoterUpdateSchema,
  PublicPromoter,
  PromoterUpdate,
  PromoterTournament,
} from "../contracts/promoters";

// The projection exposes public profile fields and aggregate counts, never followers' accounts/contact details.
export async function promoterDirectory(
  actor: Identity | null,
): Promise<PublicPromoter[]> {
  const read = async (client: import("pg").PoolClient) =>
    (
      await client.query("select private.promoter_directory() as profile")
    ).rows.map((row) => row.profile);
  return actor
    ? withIdentity(actor, readReason(actor, "promoter directory"), read)
    : withActor(null, null, read);
}
export async function promoterDetail(slug: string, actor: Identity | null) {
  const profile = (await promoterDirectory(actor)).find(
    (item) => item.slug === slug,
  );
  if (!profile) throw new HttpError(404, "Promoter not found.");
  const read = async (client: import("pg").PoolClient) => ({
    updates: (
      await client.query<PromoterUpdate>(
        "select id,kind,title,body,created_at from app.promoter_updates where organization_id=$1 order by created_at desc,id desc limit 30",
        [profile.organization_id],
      )
    ).rows,
    tournaments: (
      await client.query<PromoterTournament>(
        "select * from private.promoter_tournaments($1)",
        [profile.organization_id],
      )
    ).rows,
  });
  return {
    profile,
    ...(actor
      ? await withIdentity(actor, readReason(actor, "promoter profile"), read)
      : await withActor(null, null, read)),
  };
}
export async function savePromoterProfile(
  actor: Identity,
  id: string,
  input: z.infer<typeof promoterProfileSchema>,
  requestId: string,
) {
  if (actor.is_platform_admin && !input.reason)
    throw new HttpError(400, "Give a reason for this profile change.");
  return withIdentity(
    actor,
    input.reason ?? readReason(actor, "promoter profile"),
    (client) =>
      once(client, actor, requestId, { id, input }, async () => {
        if (
          !(
            await client.query("select private.lock_creation($1) allowed", [id])
          ).rows[0].allowed
        )
          throw new HttpError(404, "Promoter not found.");
        // Serialize even the first profile save, when no row exists yet for SELECT FOR UPDATE.
        await client.query(
          "select pg_advisory_xact_lock(hashtextextended($1,0))",
          [`promoter-profile:${id}`],
        );
        const current = (
          await client.query(
            "select revision,slug from app.promoter_profiles where organization_id=$1 for update",
            [id],
          )
        ).rows[0];
        if (current && current.slug !== input.slug)
          throw new HttpError(
            409,
            "Keep the existing profile address so shared links remain valid.",
          );
        if ((current?.revision ?? 0) !== input.expectedRevision)
          throw new HttpError(
            412,
            "This profile changed. Reload and review before saving.",
          );
        await client.query(
          "insert into app.promoter_profiles(organization_id,slug,contact_name,location,description,website,facebook,instagram,youtube,listed) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict(organization_id) do update set slug=excluded.slug,contact_name=excluded.contact_name,location=excluded.location,description=excluded.description,website=excluded.website,facebook=excluded.facebook,instagram=excluded.instagram,youtube=excluded.youtube,listed=excluded.listed,revision=app.promoter_profiles.revision+1,updated_at=now()",
          [
            id,
            input.slug,
            input.contactName,
            input.location,
            input.description,
            input.website,
            input.facebook,
            input.instagram,
            input.youtube,
            input.listed,
          ],
        );
        await client.query(
          "insert into app.audit_events(actor_id,organization_id,action,reason) values($1,$2,'promoter.profile.updated',current_setting('app.reason',true))",
          [actor.id, id],
        );
        return {
          redirect: `/promoters/${input.slug}`,
          message: "Promoter profile saved.",
        };
      }),
  );
}
export async function followPromoter(
  actor: Identity,
  id: string,
  following: boolean,
) {
  return withIdentity(
    actor,
    readReason(actor, following ? "follow promoter" : "unfollow promoter"),
    async (client) => {
      if (
        following &&
        !(await client.query("select private.follow_emails_enabled() enabled"))
          .rows[0].enabled
      )
        throw new HttpError(
          409,
          "Follow emails are in the backlog. See the Roadmap for updates.",
        );
      await client.query("select private.follow_promoter($1,$2)", [
        id,
        following,
      ]);
      return {
        following,
        message: following
          ? "Following. Email updates are enabled for new tournaments, events and announcements."
          : "Unfollowed. Email updates have stopped.",
      };
    },
  );
}
export async function publishPromoterUpdate(
  actor: Identity,
  id: string,
  input: z.infer<typeof promoterUpdateSchema>,
  requestId: string,
) {
  if (actor.is_platform_admin && !input.reason)
    throw new HttpError(400, "Give a reason for publishing this update.");
  return withIdentity(
    actor,
    input.reason ?? readReason(actor, "publish promoter update"),
    (client) =>
      once(client, actor, requestId, { id, input }, async () => {
        if (
          !(
            await client.query("select private.lock_creation($1) allowed", [id])
          ).rows[0].allowed
        )
          throw new HttpError(404, "Promoter not found.");
        const result = await client.query(
          "insert into app.promoter_updates(organization_id,kind,title,body,created_by) values($1,$2,$3,$4,$5) returning id",
          [id, input.kind, input.title, input.body, actor.id],
        );
        await client.query(
          "insert into app.audit_events(actor_id,organization_id,action,reason,details) values($1,$2,'promoter.update.published',current_setting('app.reason',true),$3)",
          [
            actor.id,
            id,
            JSON.stringify({ updateId: result.rows[0].id, kind: input.kind }),
          ],
        );
        return {
          id: result.rows[0].id,
          message: (
            await client.query("select private.follow_emails_enabled() enabled")
          ).rows[0].enabled
            ? "Update published. Followers' email notifications are queued."
            : "Update published on the promoter profile.",
        };
      }),
  );
}
export async function unsubscribePromoter(token: string) {
  await withActor(null, null, (client) =>
    client.query("select private.unsubscribe_promoter($1)", [
      createHash("sha256").update(token).digest("hex"),
    ]),
  );
  return {
    message:
      "Email updates for this promoter have stopped. You can follow again while signed in.",
  };
}
