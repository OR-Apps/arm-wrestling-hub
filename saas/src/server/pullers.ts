import "server-only";
import sharp from "sharp";
import type { z } from "zod";
import type { PoolClient } from "pg";
import { withActor } from "./database";
import { withIdentity, type Identity } from "./actor-context";
import { once, readReason } from "./tournament-store";
import { HttpError } from "./http-errors";
import type {
  pullerProfileSchema,
  photoSchema,
  challengeSchema,
  affiliationSchema,
} from "../contracts/pullers";
import type {
  PullerProfile,
  ProfileActivity,
  Challenge,
  Affiliation,
} from "../domain/pullers";

// Every projection uses a fresh actor transaction. Only explicit safe fields leave private tables/functions.
function context<T>(
  actor: Identity | null,
  work: (client: PoolClient) => Promise<T>,
) {
  return actor
    ? withIdentity(actor, readReason(actor, "puller profile"), work)
    : withActor(null, null, work);
}
export function pullerDirectory(search: string, page: number) {
  return withActor(
    null,
    null,
    async (c) =>
      (
        await c.query("select private.puller_directory($1,$2) data", [
          search,
          (page - 1) * 24,
        ])
      ).rows[0].data as { count: number; profiles: PullerProfile[] },
  );
}
export function pullerProfile(id: string, actor: Identity | null = null) {
  return context(
    actor,
    async (c) =>
      (await c.query("select private.puller_card($1,true) profile", [id]))
        .rows[0].profile as PullerProfile | null,
  );
}
export function myPuller(actor: Identity) {
  return context(
    actor,
    async (c) =>
      (
        await c.query(
          "select private.puller_card(id,true) profile from app.puller_profiles where user_id=$1",
          [actor.id],
        )
      ).rows[0]?.profile as PullerProfile,
  );
}
export function participantPuller(id: string, actor: Identity | null) {
  return context(
    actor,
    async (c) =>
      (await c.query("select private.participant_puller($1) data", [id]))
        .rows[0].data as {
        display_name: string;
        tournament_id: string;
        tournament_name: string;
        public_event: boolean;
        profile_id: string | null;
      } | null,
  );
}
export function profileActivity(id: string): Promise<ProfileActivity> {
  return withActor(
    null,
    null,
    async (c) =>
      (
        await c.query(
          "select private.puller_tournaments($1) tournaments,private.puller_challenges($1) challenges,private.puller_promoters($1) promoters",
          [id],
        )
      ).rows[0],
  );
}
export function promoterPullers(id: string) {
  return withActor(
    null,
    null,
    async (c) =>
      (await c.query("select private.promoter_pullers($1) profiles", [id]))
        .rows[0].profiles as PullerProfile[],
  );
}
export function pullerPhoto(id: string, actor: Identity | null) {
  return context(
    actor,
    async (c) =>
      (await c.query("select private.puller_photo($1) bytes", [id])).rows[0]
        .bytes as Buffer | null,
  );
}
export function savePuller(
  actor: Identity,
  input: z.infer<typeof pullerProfileSchema>,
  key: string,
) {
  return withIdentity(
    actor,
    readReason(actor, "update own public puller profile"),
    (c) =>
      once(c, actor, key, { scope: "puller.profile", input }, async () => {
        await c.query("select id from app.users where id=$1 for share", [
          actor.id,
        ]);
        const p = (
          await c.query(
            "select id,revision from app.puller_profiles where user_id=$1 for update",
            [actor.id],
          )
        ).rows[0];
        if (!p) throw new HttpError(404, "Profile unavailable.");
        if (p.revision !== input.expectedRevision)
          throw new HttpError(
            412,
            "Your profile changed. Reload before saving.",
          );
        await c.query(
          "update app.puller_profiles set display_name=$1,nickname=$2,state=$3,country=$4,bio=$5,socials=$6,listed=$7,accepts_challenges=$8,revision=revision+1,updated_at=now() where user_id=$9",
          [
            input.displayName,
            input.nickname,
            input.state,
            input.country,
            input.bio,
            JSON.stringify(input.socials),
            input.listed,
            input.acceptsChallenges,
            actor.id,
          ],
        );
        await c.query(
          "insert into app.audit_events(actor_id,action,reason) values($1,'puller.profile.updated',current_setting('app.reason',true))",
          [actor.id],
        );
        return { message: "Puller profile saved.", revision: p.revision + 1 };
      }),
  );
}
// Decode a small raster, bound decompression, resize and re-encode without metadata; user uploads never become executable assets.
export async function normalizePhoto(data: string | null) {
  if (data === null) return null;
  const bytes = Buffer.from(data, "base64");
  if (bytes.length < 16 || bytes.length > 21000)
    throw new HttpError(400, "Choose a smaller profile photograph.");
  const raster =
    bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP");
  if (!raster)
    throw new HttpError(400, "Choose a valid JPG, PNG or WebP photograph.");
  try {
    const image = sharp(bytes, { limitInputPixels: 1048576, animated: false });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw Error();
    return await image
      .rotate()
      .resize(192, 192, { fit: "cover" })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    throw new HttpError(400, "Choose a valid JPG, PNG or WebP photograph.");
  }
}
export async function savePhoto(
  actor: Identity,
  input: z.infer<typeof photoSchema>,
  key: string,
) {
  const bytes = await normalizePhoto(input.data);
  return withIdentity(
    actor,
    readReason(actor, "update own puller photograph"),
    (c) =>
      once(c, actor, key, { scope: "puller.photo", input }, async () => {
        await c.query("select private.save_puller_photo($1,$2)", [
          bytes,
          input.expectedRevision,
        ]);
        return {
          message: "Profile photograph saved.",
          revision: input.expectedRevision + 1,
        };
      }),
  );
}
export function sendChallenge(
  actor: Identity,
  input: z.infer<typeof challengeSchema>,
  key: string,
) {
  return withIdentity(
    actor,
    readReason(actor, "supermatch " + input.action),
    (c) =>
      once(c, actor, key, { scope: "supermatch", input }, async () => {
        const result = await c.query(
          "select private.challenge_command($1,$2,$3,$4,$5) id",
          [
            input.action === "request" ? input.recipientId : input.id,
            input.action,
            input.expectedRevision,
            input.action === "request" ? input.arm : null,
            input.action === "request" ? input.message : null,
          ],
        );
        return {
          id: result.rows[0].id,
          message:
            input.action === "request"
              ? "Challenge sent."
              : input.action === "accept"
                ? "Challenge accepted."
                : "Challenge updated.",
        };
      }),
  );
}
export function myChallenges(actor: Identity) {
  return withIdentity(
    actor,
    readReason(actor, "review own challenges"),
    async (c) =>
      (
        await c.query(
          "select c.*,private.puller_card(c.challenger_id,true) challenger,private.puller_card(c.recipient_id,true) recipient from app.supermatch_challenges c order by c.updated_at desc limit 100",
        )
      ).rows as Challenge[],
  );
}
export function changeAffiliation(
  actor: Identity,
  input: z.infer<typeof affiliationSchema>,
  key: string,
) {
  const reason =
    input.action !== "request" && input.reason
      ? input.reason
      : readReason(actor, "promoter affiliation " + input.action);
  if (actor.is_platform_admin && input.action !== "request" && !input.reason)
    throw new HttpError(400, "Give a reason for this affiliation decision.");
  return withIdentity(actor, reason, (c) =>
    once(c, actor, key, { scope: "affiliation", input }, async () => {
      if (
        input.action === "request" &&
        !(
          await c.query(
            "select private.puller_public(id) allowed from app.puller_profiles where user_id=$1",
            [actor.id],
          )
        ).rows[0]?.allowed
      )
        throw new HttpError(
          409,
          "Publish your puller profile before requesting a promoter affiliation.",
        );
      const result = await c.query(
        "select private.affiliation_command($1,$2,$3) id",
        [
          input.action === "request" ? input.organizationId : input.id,
          input.action,
          input.expectedRevision,
        ],
      );
      return {
        id: result.rows[0].id,
        message:
          input.action === "request"
            ? "Affiliation requested. The promoter will review it."
            : "Affiliation updated.",
      };
    }),
  );
}
export function myAffiliations(actor: Identity) {
  return withIdentity(
    actor,
    readReason(actor, "review promoter affiliations"),
    async (c) =>
      (await c.query("select private.affiliation_feed() data")).rows[0]
        .data as Affiliation[],
  );
}
