import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool } from "../../src/server/database";
import {
  promoterDirectory,
  savePromoterProfile,
  followPromoter,
  publishPromoterUpdate,
} from "../../src/server/promoters";
import { promoterProfileSchema } from "../../src/contracts/promoters";
import {
  dispatchLocalPromoterEmails,
  localNotificationConfig,
} from "../../scripts/promoter-mailer";

// Default acceptance validates profile behavior and deferred emails. No follow-email delivery test runs here.
localNotificationConfig();
const fixture = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
);
const actor = (name: string): Identity => {
  const user = fixture.users.find((u: { name: string }) => u.name === name);
  return {
    id: user.id,
    email: user.email,
    display_name: name,
    status: "active",
    is_platform_admin: name === "admin",
  };
};
const owner = actor("ownerA"),
  foreign = actor("ownerB"),
  athlete = actor("athlete"),
  db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await db.connect();
let checks = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    checks++;
  } catch (error) {
    console.error("Failed promoter/backlog check:", name);
    throw error;
  }
}
// Approved owners now receive a draft profile; preserve its stable address when exercising the first edit.
const draftProfile = (
  await db.query(
    "select slug,revision from app.promoter_profiles where organization_id=$1",
    [fixture.orgA],
  )
).rows[0];
const profile = promoterProfileSchema.parse({
  expectedRevision: draftProfile?.revision ?? 0,
  slug: draftProfile?.slug ?? `local-promoter-${randomUUID().slice(0, 8)}`,
  contactName: "Public host",
  location: "Ozarks",
  description: "Local promoter profile acceptance data.",
  website: "https://example.com",
  facebook: "https://www.facebook.com/example",
  instagram: "https://www.instagram.com/example",
  youtube: "https://www.youtube.com/@example",
  listed: true,
});
try {
  await check("sample seed creates no accounts or memberships", async () => {
    const before = (await db.query("select count(*) from auth.users")).rows[0]
      .count;
    const result = spawnSync(
      process.execPath,
      ["--env-file=.env.local", "--import", "tsx", "scripts/seed-promoters.ts"],
      { stdio: "pipe", windowsHide: true },
    );
    assert.equal(result.status, 0);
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
  });
  await check("owner profile access and foreign/athlete denial", async () => {
    await savePromoterProfile(owner, fixture.orgA, profile, randomUUID());
    for (const user of [foreign, athlete])
      await assert.rejects(
        savePromoterProfile(
          user,
          fixture.orgA,
          { ...profile, expectedRevision: 1 },
          randomUUID(),
        ),
      );
  });
  await check("stable address and optimistic version checks", async () => {
    await assert.rejects(
      savePromoterProfile(owner, fixture.orgA, profile, randomUUID()),
    );
    await assert.rejects(
      savePromoterProfile(
        owner,
        fixture.orgA,
        { ...profile, expectedRevision: 1, slug: "replaced-address" },
        randomUUID(),
      ),
    );
  });
  await check("public directory omits private account data", async () => {
    const data = await promoterDirectory(null),
      text = JSON.stringify(data);
    assert.ok(data.some((p) => p.organization_id === fixture.orgA));
    for (const secret of [
      athlete.email,
      athlete.id,
      "cell_number",
      "generation",
    ])
      assert.ok(!text.includes(secret));
  });
  await check("new email follows are blocked in service and SQL", async () => {
    assert.equal(
      (await db.query("select private.follow_emails_enabled() enabled")).rows[0]
        .enabled,
      false,
    );
    await assert.rejects(followPromoter(athlete, fixture.orgA, true));
    await assert.rejects(
      withIdentity(athlete, null, (c) =>
        c.query("select private.follow_promoter($1,true)", [fixture.orgA]),
      ),
    );
  });
  await check("existing preferences can still be withdrawn", async () => {
    await db.query(
      "insert into app.promoter_follows(organization_id,user_id) values($1,$2) on conflict do nothing",
      [fixture.orgA, athlete.id],
    );
    await followPromoter(athlete, fixture.orgA, false);
    assert.equal(
      (
        await db.query(
          "select active from app.promoter_follows where organization_id=$1 and user_id=$2",
          [fixture.orgA, athlete.id],
        )
      ).rows[0].active,
      false,
    );
  });
  await check("announcements publish without queueing email", async () => {
    const result = await publishPromoterUpdate(
      owner,
      fixture.orgA,
      {
        kind: "announcement",
        title: "Backlog-safe community news",
        body: "This announcement remains on the public profile without sending follow emails.",
      },
      randomUUID(),
    );
    assert.equal(
      (
        await db.query(
          "select count(*) from private.promoter_notification_events where source_id=$1",
          [result.id],
        )
      ).rows[0].count,
      "0",
    );
    assert.ok(!result.message.includes("queued"));
  });
  await check(
    "delivery worker is paused without contacting mailbox",
    async () => {
      const result = await dispatchLocalPromoterEmails();
      assert.equal(result.paused, true);
      assert.equal(result.sent, 0);
    },
  );
  await writeFile(
    "../.local/promoter-fixture.json",
    JSON.stringify({
      slug: profile.slug,
      organizationId: fixture.orgA,
      profile: (await promoterDirectory(owner)).find(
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
        followEmails: "backlog-disabled",
        followEmailsSent: 0,
        scope:
          "Profiles/privacy/authority and default-off email service/SQL/worker guards",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Promoter/backlog checks passed: ${checks}; follow emails remain disabled.`,
  );
} finally {
  await db.end();
  await pool().end();
}
