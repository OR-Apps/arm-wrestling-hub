import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import pg from "pg";
import {
  promoterDirectory,
  savePromoterProfile,
  followPromoter,
  publishPromoterUpdate,
  unsubscribePromoter,
} from "../../src/server/promoters";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool, withActor } from "../../src/server/database";
import { promoterProfileSchema } from "../../src/contracts/promoters";
import {
  dispatchLocalPromoterEmails,
  localNotificationConfig,
} from "../../scripts/promoter-mailer";
import { createTournament } from "../../src/server/tournaments";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { eventSnapshot } from "../../src/server/tournament-store";
import {
  createTournamentSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";

// Only isolated generated accounts and local mail capture are used; real administrator passwords are never read.
localNotificationConfig();
const fixture = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
);
const actor = (name: string): Identity => {
  const u = fixture.users.find((u: { name: string }) => u.name === name);
  return {
    id: u.id,
    email: u.email,
    display_name: name,
    status: "active",
    is_platform_admin: name === "admin",
  };
};
const a = actor("ownerA"),
  b = actor("ownerB"),
  athlete = actor("athlete"),
  admin = actor("admin");
const db = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await db.connect();
if (!process.argv.includes("--allow-backlog-email-test"))
  throw new Error(
    "Follow emails are deferred. Explicit local backlog-test opt-in is required.",
  );
const previousFlag = (
  await db.query("select private.follow_emails_enabled() enabled")
).rows[0].enabled;
await db.query(
  "update private.product_features set enabled=true where key='follow_emails'",
);
let checks = 0;
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks++;
  } catch (error) {
    console.error("Failed promoter check:", name);
    throw error;
  }
}
const settings = promoterProfileSchema.parse({
  expectedRevision: 0,
  slug: `local-promoter-${randomUUID().slice(0, 8)}`,
  contactName: "Public host",
  location: "Ozarks",
  description:
    "Community tournaments and updates for local browser acceptance.",
  website: "https://example.com",
  facebook: "https://www.facebook.com/example",
  instagram: "https://www.instagram.com/example",
  youtube: "https://www.youtube.com/@example",
  listed: true,
});
async function eventFor(updateId: string) {
  return (
    await db.query(
      "select id from private.promoter_notification_events where source_id=$1",
      [updateId],
    )
  ).rows[0].id as string;
}
async function post(title: string) {
  return publishPromoterUpdate(
    a,
    fixture.orgA,
    {
      kind: "announcement",
      title,
      body: "New community news for followers in the local mailbox.",
    },
    randomUUID(),
  );
}
async function command(id: string, value: TournamentCommand) {
  return runTournamentCommand(
    a,
    id,
    (await eventSnapshot(id, a)).tournament.revision,
    value,
    randomUUID(),
  );
}
try {
  await check(
    "sample import is idempotent and creates no accounts or grants",
    async () => {
      const before = (await db.query("select count(*) from auth.users")).rows[0]
        .count;
      const result = spawnSync(
        process.execPath,
        [
          "--env-file=.env.local",
          "--import",
          "tsx",
          "scripts/seed-promoters.ts",
        ],
        { stdio: "pipe", windowsHide: true },
      );
      assert.equal(
        result.status,
        0,
        "Sample import failed; private diagnostics suppressed.",
      );
      assert.equal(
        (await db.query("select count(*) from auth.users")).rows[0].count,
        before,
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.organization_memberships m join app.promoter_profiles p on p.organization_id=m.organization_id where p.is_sample",
          )
        ).rows[0].count,
        "0",
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.promoter_profiles where is_sample",
          )
        ).rows[0].count,
        "28",
      );
    },
  );
  await check(
    "owner manages own profile; foreign staff and athletes cannot",
    async () => {
      await savePromoterProfile(a, fixture.orgA, settings, randomUUID());
      await assert.rejects(
        savePromoterProfile(
          b,
          fixture.orgA,
          { ...settings, expectedRevision: 1 },
          randomUUID(),
        ),
      );
      await assert.rejects(
        savePromoterProfile(
          athlete,
          fixture.orgA,
          { ...settings, expectedRevision: 1 },
          randomUUID(),
        ),
      );
    },
  );
  await check(
    "concurrent first profile saves cannot silently overwrite",
    async () => {
      const input = {
        ...settings,
        slug: `hidden-${randomUUID().slice(0, 8)}`,
        listed: false,
      };
      const results = await Promise.allSettled([
        savePromoterProfile(b, fixture.orgB, input, randomUUID()),
        savePromoterProfile(
          b,
          fixture.orgB,
          {
            ...input,
            description: "A competing initial profile must be reviewed again.",
          },
          randomUUID(),
        ),
      ]);
      assert.equal(
        results.filter((result) => result.status === "fulfilled").length,
        1,
      );
      assert.equal(
        (
          await db.query(
            "select revision from app.promoter_profiles where organization_id=$1",
            [fixture.orgB],
          )
        ).rows[0].revision,
        1,
      );
    },
  );
  await check(
    "public projection excludes private contacts, followers and unlisted profiles",
    async () => {
      const data = await promoterDirectory(null),
        text = JSON.stringify(data);
      assert.ok(data.some((p) => p.organization_id === fixture.orgA));
      assert.ok(!data.some((p) => p.organization_id === fixture.orgB));
      for (const privateValue of [
        athlete.id,
        athlete.email,
        "cell_number",
        "user_id",
        "generation",
      ])
        assert.ok(!text.includes(privateValue));
    },
  );
  await check(
    "profile revisions and stable links prevent stale overwrite",
    async () => {
      await assert.rejects(
        savePromoterProfile(a, fixture.orgA, settings, randomUUID()),
      );
      await assert.rejects(
        savePromoterProfile(
          a,
          fixture.orgA,
          { ...settings, expectedRevision: 1, slug: "replaced-address" },
          randomUUID(),
        ),
      );
    },
  );
  await check(
    "follow is private, idempotent and requires an active actor",
    async () => {
      await followPromoter(athlete, fixture.orgA, true);
      await followPromoter(athlete, fixture.orgA, true);
      assert.equal(
        (
          await db.query(
            "select count(*) from app.promoter_follows where organization_id=$1 and user_id=$2",
            [fixture.orgA, athlete.id],
          )
        ).rows[0].count,
        "1",
      );
      await assert.rejects(
        withActor(null, null, (c) =>
          c.query("select private.follow_promoter($1,true)", [fixture.orgA]),
        ),
      );
      await assert.rejects(followPromoter(athlete, fixture.orgB, true));
      const own = (await promoterDirectory(athlete)).find(
        (p) => p.organization_id === fixture.orgA,
      )!;
      assert.equal(own.following, true);
      await assert.rejects(
        withIdentity(athlete, null, (c) =>
          c.query("select * from private.promoter_email_deliveries"),
        ),
      );
    },
  );
  let first = "",
    firstEvent = "";
  await check(
    "publishing and outbox commit together, retries do not duplicate",
    async () => {
      const key = randomUUID(),
        input = {
          kind: "announcement" as const,
          title: `Mail acceptance ${randomUUID()}`,
          body: "A real local inbox notification with safe public event details.",
        };
      const result = await publishPromoterUpdate(a, fixture.orgA, input, key);
      assert.deepEqual(
        await publishPromoterUpdate(a, fixture.orgA, input, key),
        result,
      );
      first = result.id;
      firstEvent = await eventFor(first);
      assert.equal(
        (
          await db.query(
            "select count(*) from private.promoter_email_deliveries where event_id=$1",
            [firstEvent],
          )
        ).rows[0].count,
        "1",
      );
      await assert.rejects(
        publishPromoterUpdate(b, fixture.orgA, input, randomUUID()),
      );
      const before = (
        await db.query(
          "select count(*) from private.promoter_notification_events",
        )
      ).rows[0].count;
      await assert.rejects(
        withIdentity(a, "Rollback publication test", async (c) => {
          await c.query(
            "insert into app.promoter_updates(organization_id,kind,title,body,created_by) values($1,'announcement','Rollback test','This transaction must not notify anybody',$2)",
            [fixture.orgA, a.id],
          );
          throw new Error("rollback");
        }),
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from private.promoter_notification_events",
          )
        ).rows[0].count,
        before,
      );
    },
  );
  let token = "";
  await check(
    "actual inbox delivery is single-recipient and contains safe opt-out",
    async () => {
      const totals = await dispatchLocalPromoterEmails(25, [firstEvent]);
      assert.equal(totals.sent, 1);
      const inbox = await (
        await fetch("http://127.0.0.1:54324/api/v1/messages")
      ).json();
      const message = inbox.messages.find(
        (m: { To: { Address: string }[]; Subject: string }) =>
          m.To?.some((to) => to.Address === athlete.email) &&
          m.Subject.includes("Mail acceptance"),
      );
      assert.ok(message);
      const content = await (
        await fetch(`http://127.0.0.1:54324/api/v1/message/${message.ID}`)
      ).json();
      token =
        String(content.HTML).match(
          /\/email-preferences\/([A-Za-z0-9_-]{43})/,
        )?.[1] ?? "";
      assert.ok(token);
      assert.equal(message.To.length, 1);
      assert.equal(
        (await dispatchLocalPromoterEmails(25, [firstEvent])).sent,
        0,
      );
    },
  );
  await check(
    "unsubscribing cancels queued mail and re-follow does not revive it",
    async () => {
      const pending = await eventFor(
        (await post("Queued before unsubscribe")).id,
      );
      await unsubscribePromoter(token);
      assert.equal(
        (await promoterDirectory(athlete)).find(
          (p) => p.organization_id === fixture.orgA,
        )!.following,
        false,
      );
      await followPromoter(athlete, fixture.orgA, true);
      assert.equal(
        (await dispatchLocalPromoterEmails(25, [pending])).cancelled,
        1,
      );
    },
  );
  await check(
    "concurrent workers deliver a queued event once in normal operation",
    async () => {
      const event = await eventFor(
        (await post("Concurrent local delivery")).id,
      );
      const results = await Promise.all([
        dispatchLocalPromoterEmails(25, [event]),
        dispatchLocalPromoterEmails(25, [event]),
      ]);
      assert.equal(
        results.reduce((n, r) => n + r.sent, 0),
        1,
      );
    },
  );
  await check(
    "temporary mailbox failure retries without marking mail sent",
    async () => {
      const event = await eventFor((await post("Retry mailbox test")).id),
        original = process.env.LOCAL_MAILPIT_URL;
      try {
        process.env.LOCAL_MAILPIT_URL = "http://127.0.0.1:1";
        assert.equal(
          (await dispatchLocalPromoterEmails(1, [event])).retried,
          1,
        );
      } finally {
        if (original) process.env.LOCAL_MAILPIT_URL = original;
        else delete process.env.LOCAL_MAILPIT_URL;
      }
      assert.equal(
        (
          await db.query(
            "select status from private.promoter_email_deliveries where event_id=$1",
            [event],
          )
        ).rows[0].status,
        "pending",
      );
      await db.query(
        "update private.promoter_email_deliveries set available_at=now() where event_id=$1",
        [event],
      );
      assert.equal((await dispatchLocalPromoterEmails(1, [event])).sent, 1);
    },
  );
  await check(
    "new public tournament alerts deduplicate; draft and unlisted events do not notify",
    async () => {
      const create = createTournamentSchema.parse({
        organizationId: fixture.orgA,
        name: "Notification tournament",
        startsAt: "2027-02-01T10:00",
        timeZone: "America/Chicago",
        seedDefaults: true,
      });
      const event = await createTournament(a, create, randomUUID());
      assert.equal(
        (
          await db.query(
            "select count(*) from private.promoter_notification_events where source_id=$1",
            [event.id],
          )
        ).rows[0].count,
        "0",
      );
      await command(event.id, {
        type: "status",
        status: "published",
        reason: "Publish notification test",
      });
      await command(event.id, {
        type: "status",
        status: "registration_open",
        reason: "Open notification test",
      });
      assert.equal(
        (
          await db.query(
            "select count(*) from private.promoter_notification_events where source_id=$1",
            [event.id],
          )
        ).rows[0].count,
        "1",
      );
      const hidden = await createTournament(
        a,
        { ...create, visibility: "unlisted" },
        randomUUID(),
      );
      await command(hidden.id, {
        type: "status",
        status: "published",
        reason: "Publish unlisted test",
      });
      assert.equal(
        (
          await db.query(
            "select count(*) from private.promoter_notification_events where source_id=$1",
            [hidden.id],
          )
        ).rows[0].count,
        "0",
      );
    },
  );
  await check(
    "current activation and profile visibility cancel pending delivery",
    async () => {
      const event = await eventFor(
        (await post("Deactivated follower test")).id,
      );
      await db.query("update app.users set status='deactivated' where id=$1", [
        athlete.id,
      ]);
      try {
        assert.equal(
          (await dispatchLocalPromoterEmails(25, [event])).cancelled,
          1,
        );
      } finally {
        await db.query("update app.users set status='active' where id=$1", [
          athlete.id,
        ]);
      }
      const hidden = await eventFor((await post("Unlisted profile test")).id);
      await savePromoterProfile(
        a,
        fixture.orgA,
        { ...settings, expectedRevision: 1, listed: false },
        randomUUID(),
      );
      assert.equal(
        (await dispatchLocalPromoterEmails(25, [hidden])).cancelled,
        1,
      );
      await savePromoterProfile(
        a,
        fixture.orgA,
        { ...settings, expectedRevision: 2 },
        randomUUID(),
      );
    },
  );
  await check(
    "administrator manages any profile with an audited reason",
    async () => {
      await assert.rejects(
        savePromoterProfile(
          admin,
          fixture.orgA,
          { ...settings, expectedRevision: 3 },
          randomUUID(),
        ),
      );
      await savePromoterProfile(
        admin,
        fixture.orgA,
        {
          ...settings,
          expectedRevision: 3,
          reason: "Cross-promoter profile administration acceptance",
        },
        randomUUID(),
      );
    },
  );
  await writeFile(
    "../.local/promoter-fixture.json",
    JSON.stringify({
      slug: settings.slug,
      organizationId: fixture.orgA,
      profile: (await promoterDirectory(a)).find(
        (p) => p.organization_id === fixture.orgA,
      ),
    }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/promoter-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        realPostgreSQL: true,
        realLocalMailbox: true,
        sampleProfiles: 28,
        externalEmailsSent: 0,
        scope:
          "Local profile authority/privacy, opt-in/out, transactional publication, deduplication, concurrent delivery and retries",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Promoter security/mail checks passed: ${checks}; local mailbox captured notifications; no external mail sent.`,
  );
} finally {
  await db.query(
    "update private.product_features set enabled=$1 where key='follow_emails'",
    [previousFlag],
  );
  await db.end();
  await pool().end();
}
