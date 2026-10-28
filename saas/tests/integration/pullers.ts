import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool } from "../../src/server/database";
import {
  myPuller,
  pullerProfile,
  pullerDirectory,
  savePuller,
  savePhoto,
  pullerPhoto,
  normalizePhoto,
  sendChallenge,
  myChallenges,
  changeAffiliation,
  myAffiliations,
  profileActivity,
  promoterPullers,
  participantPuller,
} from "../../src/server/pullers";
import { promoterProfileSchema } from "../../src/contracts/promoters";
import { savePromoterProfile } from "../../src/server/promoters";

// All acceptance identities are synthetic and loopback-only; source samples and owner administrator passwords are never required.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL", "SUPABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw Error("Local integration services required.");
const base = JSON.parse(
  await readFile("../.local/tournament-fixture.json", "utf8"),
);
const actor = (name: string): Identity => {
  const u = base.users.find((u: { name: string }) => u.name === name);
  return {
    id: u.id,
    display_name: name,
    email: u.email,
    is_platform_admin: name === "admin",
    status: "active",
  };
};
const a = actor("athlete"),
  b = actor("athlete2"),
  ownerA = actor("ownerA"),
  ownerB = actor("ownerB"),
  admin = actor("admin");
const db = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await db.connect();
let checks = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    checks++;
  } catch (e) {
    console.error("Failed puller check:", name);
    throw e;
  }
}
async function edit(who: Identity, overrides: Record<string, unknown> = {}) {
  const p = await myPuller(who);
  const input = {
    expectedRevision: p.revision,
    displayName: p.display_name,
    nickname: p.nickname,
    state: p.state,
    country: p.country,
    bio: p.bio,
    socials: p.socials,
    listed: p.listed,
    acceptsChallenges: p.accepts_challenges,
    ...overrides,
  };
  return savePuller(
    who,
    input as Parameters<typeof savePuller>[1],
    randomUUID(),
  );
}
let challengeId = "",
  affiliationId = "";
const bProfileId = (await myPuller(b)).id;
try {
  await check(
    "previously private active profiles are public without changing their stored choice or account ID",
    async () => {
      await db.query(
        "update app.puller_profiles set listed=false where user_id=$1",
        [a.id],
      );
      const p = await myPuller(a);
      assert.notEqual(p.id, a.id);
      assert.equal(p.listed, true);
      assert.equal((await pullerProfile(p.id))?.id, p.id);
      // Replaced security-definer helpers stay restricted to the application role with fixed search paths.
      const helpers = await db.query(
        "select p.proname,p.proconfig,has_function_privilege('app_runtime',p.oid,'execute') runtime,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('puller_public','puller_card','search_registration_accounts')",
      );
      assert.equal(helpers.rowCount, 3);
      for (const helper of helpers.rows) {
        assert.equal(helper.runtime, true);
        assert.equal(helper.anon, false);
        assert.equal(helper.authenticated, false);
        assert.deepEqual(helper.proconfig, ['search_path=""']);
      }
      assert.equal(
        (
          await db.query(
            "select listed from app.puller_profiles where user_id=$1",
            [a.id],
          )
        ).rows[0].listed,
        false,
      );
    },
  );
  await check(
    "public profile and directory projections exclude account and contact fields",
    async () => {
      await edit(a, {
        displayName: "Profile browser A",
        nickname: "The Ridge",
        state: "MO",
        bio: "Synthetic athlete profile for local acceptance.",
        socials: {
          instagram: "https://instagram.com/example-puller",
          youtube: "https://youtube.com/@example-puller",
        },
        listed: true,
      });
      await edit(b, {
        displayName: "Profile browser B",
        nickname: "The Summit",
        state: "AR",
        listed: true,
      });
      const p = await myPuller(a),
        publicCard = await pullerProfile(p.id);
      assert.equal(publicCard?.nickname, "The Ridge");
      const encoded = JSON.stringify(publicCard);
      for (const secret of [
        a.id,
        a.email,
        "cell_number",
        "user_id",
        "is_platform_admin",
        "birth_date",
      ])
        assert.ok(!encoded.includes(secret));
      assert.ok(
        (await pullerDirectory("The Ridge", 1)).profiles.some(
          (x) => x.id === p.id,
        ),
      );
    },
  );
  await check(
    "other actors cannot read private profile rows or change profile identity",
    async () => {
      assert.equal(
        (
          await withIdentity(b, null, (c) =>
            c.query("select id from app.puller_profiles where user_id=$1", [
              a.id,
            ]),
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await withIdentity(b, null, (c) =>
            c.query(
              "update app.puller_profiles set nickname='Forged' where user_id=$1",
              [a.id],
            ),
          )
        ).rowCount,
        0,
      );
      await assert.rejects(
        withIdentity(a, null, (c) =>
          c.query(
            "update app.puller_profiles set user_id=$1 where user_id=$2",
            [b.id, a.id],
          ),
        ),
      );
    },
  );
  await check(
    "profile updates are idempotent and reject stale or concurrent edits",
    async () => {
      const p = await myPuller(a),
        input = {
          expectedRevision: p.revision,
          displayName: p.display_name,
          nickname: p.nickname,
          state: p.state,
          country: p.country,
          bio: p.bio,
          socials: p.socials,
          listed: true,
          acceptsChallenges: true,
        },
        key = randomUUID();
      await savePuller(a, input, key);
      await savePuller(a, input, key);
      assert.equal((await myPuller(a)).revision, p.revision + 1);
      await assert.rejects(savePuller(a, { ...input, bio: "Changed" }, key));
      const version = (await myPuller(a)).revision;
      const attempts = await Promise.allSettled([
        savePuller(
          a,
          { ...input, expectedRevision: version, bio: "First concurrent edit" },
          randomUUID(),
        ),
        savePuller(
          a,
          {
            ...input,
            expectedRevision: version,
            bio: "Second concurrent edit",
          },
          randomUUID(),
        ),
      ]);
      assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
    },
  );
  await check(
    "photographs are bounded rasters with stripped metadata and no private table grants",
    async () => {
      const raw = await sharp({
        create: { width: 96, height: 120, channels: 3, background: "#6859bb" },
      })
        .jpeg()
        .withMetadata({
          exif: { IFD0: { Artist: "Synthetic private metadata" } },
        })
        .toBuffer();
      const p = await myPuller(a);
      await savePhoto(
        a,
        { expectedRevision: p.revision, data: raw.toString("base64") },
        randomUUID(),
      );
      const normalized = await pullerPhoto(p.id, null);
      assert.ok(normalized);
      const meta = await sharp(normalized).metadata();
      assert.equal(meta.width, 192);
      assert.equal(meta.height, 192);
      assert.equal(meta.exif, undefined);
      await assert.rejects(
        normalizePhoto(
          Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
            "base64",
          ),
        ),
      );
      assert.equal(
        (
          await db.query(
            "select has_table_privilege('app_runtime','private.puller_photos','SELECT') allowed",
          )
        ).rows[0].allowed,
        false,
      );
    },
  );
  await check(
    "self challenges and opted-out opponents are rejected",
    async () => {
      const pa = await myPuller(a),
        pb = await myPuller(b);
      await assert.rejects(
        sendChallenge(
          a,
          {
            action: "request",
            recipientId: pa.id,
            expectedRevision: 0,
            arm: "Right",
            message: "Self challenge must be rejected.",
          },
          randomUUID(),
        ),
      );
      await edit(b, { acceptsChallenges: false });
      await assert.rejects(
        sendChallenge(
          a,
          {
            action: "request",
            recipientId: pb.id,
            expectedRevision: 0,
            arm: "Right",
            message: "No challenge without consent.",
          },
          randomUUID(),
        ),
      );
      await edit(b, { acceptsChallenges: true });
    },
  );
  await check(
    "pending challenge is private, idempotent and cannot be accepted by its sender",
    async () => {
      const pa = await myPuller(a),
        pb = await myPuller(b),
        input = {
          action: "request" as const,
          recipientId: pb.id,
          expectedRevision: 0 as const,
          arm: "Right" as const,
          message: "Synthetic one-on-one request; no scored event.",
        },
        key = randomUUID();
      challengeId = (await sendChallenge(a, input, key)).id;
      await assert.rejects(
        sendChallenge(
          b,
          {
            action: "request",
            recipientId: pa.id,
            expectedRevision: 0,
            arm: "Left",
            message: "A reversed pending pair is still a duplicate.",
          },
          randomUUID(),
        ),
      );
      assert.equal((await sendChallenge(a, input, key)).id, challengeId);
      assert.equal((await profileActivity(pa.id)).challenges.length, 0);
      assert.equal(
        (await myChallenges(ownerB)).filter((c) => c.id === challengeId).length,
        0,
      );
      await assert.rejects(
        sendChallenge(
          a,
          { action: "accept", id: challengeId, expectedRevision: 1 },
          randomUUID(),
        ),
      );
      await assert.rejects(
        sendChallenge(
          ownerB,
          { action: "accept", id: challengeId, expectedRevision: 1 },
          randomUUID(),
        ),
      );
    },
  );
  await check(
    "only one concurrent challenge response commits and accepted activity is truthful",
    async () => {
      const results = await Promise.allSettled([
        sendChallenge(
          b,
          { action: "accept", id: challengeId, expectedRevision: 1 },
          randomUUID(),
        ),
        sendChallenge(
          b,
          { action: "decline", id: challengeId, expectedRevision: 1 },
          randomUUID(),
        ),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const c = (await myChallenges(a)).find((x) => x.id === challengeId)!;
      assert.equal(c.revision, 2);
      if (c.status === "declined") {
        challengeId = (
          await sendChallenge(
            a,
            {
              action: "request",
              recipientId: bProfileId,
              expectedRevision: 0,
              arm: "Left",
              message: "Another synthetic challenge.",
            },
            randomUUID(),
          )
        ).id;
        await sendChallenge(
          b,
          { action: "accept", id: challengeId, expectedRevision: 1 },
          randomUUID(),
        );
      }
      const activity = await profileActivity((await myPuller(a)).id);
      assert.ok(activity.challenges.some((c) => c.id === challengeId));
      assert.ok(!JSON.stringify(activity).includes("Synthetic one-on-one"));
      assert.equal(
        (
          await db.query("select count(*) from app.brackets where id=$1", [
            challengeId,
          ])
        ).rows[0].count,
        "0",
      );
    },
  );
  await check(
    "obsolete private preference cannot hide a profile, its photo or accepted challenge",
    async () => {
      const pa = await myPuller(a);
      await edit(a, { listed: false });
      assert.equal((await pullerProfile(pa.id))?.id, pa.id);
      assert.ok(await pullerPhoto(pa.id, null));
      assert.ok(await pullerPhoto(pa.id, a));
      assert.equal(
        (await profileActivity(bProfileId)).challenges.some(
          (c) => c.id === challengeId,
        ),
        true,
      );
      assert.equal((await myPuller(a)).listed, true);
    },
  );
  await check(
    "participants can withdraw accepted challenges and terminal states reject stale actions",
    async () => {
      const c = (await myChallenges(b)).find((c) => c.id === challengeId)!;
      await sendChallenge(
        b,
        { action: "cancel", id: challengeId, expectedRevision: c.revision },
        randomUUID(),
      );
      assert.equal(
        (await profileActivity((await myPuller(a)).id)).challenges.some(
          (c) => c.id === challengeId,
        ),
        false,
      );
      await assert.rejects(
        sendChallenge(
          b,
          {
            action: "accept",
            id: challengeId,
            expectedRevision: c.revision + 1,
          },
          randomUUID(),
        ),
      );
    },
  );
  await check(
    "daily challenge limit bounds repeated request/cancel attempts",
    async () => {
      const target = (await myPuller(a)).id;
      for (let i = 0; i < 10; i++) {
        const r = await sendChallenge(
          b,
          {
            action: "request",
            recipientId: target,
            expectedRevision: 0,
            arm: "Right",
            message: "Synthetic rate-limit request " + i,
          },
          randomUUID(),
        );
        await sendChallenge(
          b,
          { action: "cancel", id: r.id, expectedRevision: 1 },
          randomUUID(),
        );
      }
      await assert.rejects(
        sendChallenge(
          b,
          {
            action: "request",
            recipientId: target,
            expectedRevision: 0,
            arm: "Right",
            message: "Eleventh request is rejected.",
          },
          randomUUID(),
        ),
        (e: unknown) =>
          e instanceof Error && e.message === "Daily challenge limit reached.",
      );
    },
  );
  await check(
    "approved promoter owner gets a draft profile and preserves actual role authority",
    async () => {
      const applicationId = randomUUID();
      await withIdentity(a, null, (c) =>
        c.query(
          "insert into app.promoter_applications(id,applicant_id,organization_name,description) values($1,$2,$3,$4)",
          [
            applicationId,
            a.id,
            "Synthetic profile application " + applicationId.slice(0, 8),
            "Synthetic application for a draft promoter profile.",
          ],
        ),
      );
      const approved = await withIdentity(
        admin,
        "Approve synthetic promoter profile acceptance",
        (c) =>
          c.query("select private.review_application($1,true) id", [
            applicationId,
          ]),
      );
      const id = approved.rows[0].id;
      const p = (
        await db.query(
          "select listed from app.promoter_profiles where organization_id=$1",
          [id],
        )
      ).rows[0];
      assert.equal(p.listed, false);
      assert.equal(
        (
          await db.query(
            "select role from app.organization_memberships where organization_id=$1 and user_id=$2",
            [id, a.id],
          )
        ).rows[0].role,
        "owner",
      );
      assert.equal(
        (
          await db.query(
            "select is_platform_admin from app.users where id=$1",
            [a.id],
          )
        ).rows[0].is_platform_admin,
        false,
      );
    },
  );
  await check(
    "affiliation requires promoter consent and never grants a staff membership",
    async () => {
      const current = (
        await db.query(
          "select revision,slug from app.promoter_profiles where organization_id=$1",
          [base.orgA],
        )
      ).rows[0];
      await savePromoterProfile(
        ownerA,
        base.orgA,
        promoterProfileSchema.parse({
          expectedRevision: current.revision,
          slug: current.slug,
          contactName: "",
          location: "MO",
          description: "Synthetic promoter for affiliation acceptance.",
          website: "",
          facebook: "",
          instagram: "",
          youtube: "",
          listed: true,
        }),
        randomUUID(),
      );
      const before = (
        await db.query(
          "select count(*) from app.organization_memberships where user_id=$1 and organization_id=$2",
          [b.id, base.orgA],
        )
      ).rows[0].count;
      affiliationId = (
        await changeAffiliation(
          b,
          { action: "request", organizationId: base.orgA, expectedRevision: 0 },
          randomUUID(),
        )
      ).id;
      assert.ok((await myAffiliations(b)).some((a) => a.id === affiliationId));
      assert.ok(
        (await myAffiliations(ownerA)).some((a) => a.id === affiliationId),
      );
      assert.ok(
        !(await myAffiliations(ownerB)).some((a) => a.id === affiliationId),
      );
      await assert.rejects(
        changeAffiliation(
          ownerB,
          { action: "approve", id: affiliationId, expectedRevision: 1 },
          randomUUID(),
        ),
      );
      // Unrelated actors must not learn even revision metadata from a guessed private request ID.
      await assert.rejects(
        withIdentity(ownerB, null, (c) =>
          c.query("select private.affiliation_command($1,'approve',99999)", [
            affiliationId,
          ]),
        ),
        (error: unknown) =>
          error instanceof Error && "code" in error && error.code === "42501",
      );
      assert.equal(
        (await promoterPullers(base.orgA)).some((p) => p.id === bProfileId),
        false,
      );
      await changeAffiliation(
        ownerA,
        { action: "approve", id: affiliationId, expectedRevision: 1 },
        randomUUID(),
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.organization_memberships where user_id=$1 and organization_id=$2",
            [b.id, base.orgA],
          )
        ).rows[0].count,
        before,
      );
      assert.ok(
        (await promoterPullers(base.orgA)).some((p) => p.id === bProfileId),
      );
    },
  );
  await check(
    "withdrawal removes both public affiliation projections and stale decisions fail",
    async () => {
      await changeAffiliation(
        b,
        { action: "withdraw", id: affiliationId, expectedRevision: 2 },
        randomUUID(),
      );
      assert.equal((await profileActivity(bProfileId)).promoters.length, 0);
      assert.equal(
        (await promoterPullers(base.orgA)).some((p) => p.id === bProfileId),
        false,
      );
      await assert.rejects(
        changeAffiliation(
          ownerA,
          { action: "approve", id: affiliationId, expectedRevision: 1 },
          randomUUID(),
        ),
      );
    },
  );
  await check(
    "concurrent affiliation approval/withdrawal commits only one reviewed version",
    async () => {
      const request = await changeAffiliation(
        b,
        { action: "request", organizationId: base.orgA, expectedRevision: 0 },
        randomUUID(),
      );
      const attempts = await Promise.allSettled([
        changeAffiliation(
          ownerA,
          { action: "approve", id: request.id, expectedRevision: 1 },
          randomUUID(),
        ),
        changeAffiliation(
          b,
          { action: "withdraw", id: request.id, expectedRevision: 1 },
          randomUUID(),
        ),
      ]);
      assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
      const current = (await myAffiliations(b)).find(
        (i) => i.id === request.id,
      )!;
      if (current.status === "approved")
        await changeAffiliation(
          b,
          {
            action: "withdraw",
            id: current.id,
            expectedRevision: current.revision,
          },
          randomUUID(),
        );
    },
  );
  await check(
    "real support profile edits retain real/effective administrator attribution",
    async () => {
      const credential = base.users.find(
          (u: { name: string }) => u.name === "admin",
        ),
        login = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
      const signed = await login.auth.signInWithPassword({
        email: credential.email,
        password: credential.password,
      });
      assert.ok(signed.data.session);
      const claims = JSON.parse(
          Buffer.from(
            signed.data.session.access_token.split(".")[1],
            "base64url",
          ).toString(),
        ),
        session = claims.session_id;
      const hash = createHash("sha256").update(randomBytes(32)).digest("hex");
      const grant = await withIdentity(
        admin,
        "Test authorized public-profile support action",
        (c) =>
          c.query("select private.start_support($1,$2,$3) id", [
            a.id,
            session,
            hash,
          ]),
      );
      const supportId = grant.rows[0].id;
      await edit(
        {
          ...a,
          authSessionId: session,
          support: {
            id: supportId,
            realActorId: admin.id,
            realActorName: "admin",
            expiresAt: new Date(Date.now() + 60000).toISOString(),
            reason: "Synthetic profile support acceptance",
          },
        },
        {
          bio: "Synthetic local public profile updated during authorized support.",
        },
      );
      const audit = (
        await db.query(
          "select actor_id,real_actor_id from app.audit_events where support_session_id=$1 and action='puller.profile.updated'",
          [supportId],
        )
      ).rows[0];
      assert.equal(audit.actor_id, a.id);
      assert.equal(audit.real_actor_id, admin.id);
      await withIdentity(admin, "End synthetic profile support test", (c) =>
        c.query("select private.end_support($1,$2)", [hash, session]),
      );
      await login.auth.signOut();
    },
  );
  await check(
    "deactivated actors and forged support contexts cannot publish profiles",
    async () => {
      await db.query("update app.users set status='deactivated' where id=$1", [
        b.id,
      ]);
      assert.equal(await pullerProfile(bProfileId), null);
      await assert.rejects(edit(b, { nickname: "Denied update" }));
      await db.query("update app.users set status='active' where id=$1", [
        b.id,
      ]);
      await assert.rejects(
        edit(
          {
            ...a,
            authSessionId: randomUUID(),
            support: {
              id: randomUUID(),
              realActorId: admin.id,
              realActorName: "admin",
              expiresAt: new Date(Date.now() + 60000).toISOString(),
              reason: "Forged synthetic support context",
            },
          },
          { bio: "Denied forged support write" },
        ),
      );
    },
  );
  await check(
    "event participant links preserve scope and do not infer an account by name",
    async () => {
      const row = (
        await db.query(
          "select p.id,p.user_id,t.visibility from app.event_participants p join app.tournaments t on t.id=p.tournament_id where p.user_id is null and t.visibility='public' limit 1",
        )
      ).rows[0];
      assert.ok(
        row,
        "Synthetic tournament setup provides a walk-in participant.",
      );
      const value = await participantPuller(row.id, admin);
      assert.equal(value?.profile_id, null);
      assert.equal(await participantPuller(randomUUID(), null), null);
    },
  );
  await writeFile(
    "../.local/puller-fixture.json",
    JSON.stringify({
      a: (await myPuller(a)).id,
      b: bProfileId,
      orgA: base.orgA,
      orgB: base.orgB,
    }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/puller-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        scope:
          "Public active profiles with private contacts, revision/idempotency, challenge consent and promoter affiliation isolation",
        remoteServices: false,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Puller profile/challenge/affiliation PostgreSQL checks passed: ${checks}.`,
  );
} finally {
  await db.end();
  await pool().end();
}
