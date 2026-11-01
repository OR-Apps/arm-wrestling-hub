import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool, withActor } from "../../src/server/database";
import {
  ownBirthDate,
  setBirthDate,
  collectBirthDate,
} from "../../src/server/private-profile";
import { myPuller, pullerProfile } from "../../src/server/pullers";

// All reads/writes exercise the restricted runtime against synthetic loopback fixtures; owner access only sets/restores test activation.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL", "SUPABASE_URL"])
  if (!["localhost", "127.0.0.1"].includes(new URL(process.env[key]!).hostname))
    throw Error("Local services required.");
const fixture = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
);
const actor = (name: string): Identity => ({
  ...fixture.users.find((u: { name: string }) => u.name === name),
  display_name: name,
  status: "active",
  is_platform_admin: name === "admin",
});
const a = actor("athlete"),
  b = actor("ownerA"),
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
  } catch (error) {
    console.error("Private birth-date check failed:", name);
    throw error;
  }
}
const save = (who: Identity, value: string) =>
  withIdentity(who, null, (c) => setBirthDate(c, who, value));
const collect = (value: string) =>
  withIdentity(a, null, (c) => collectBirthDate(c, a, value));
const denied = (e: unknown) => (e as { code: string }).code === "42501";
try {
  if (![a, b, admin].every((who) => who.email.endsWith("@example.invalid")))
    throw Error("Synthetic fixtures required.");
  await save(a, "");
  await check(
    "optional date has no dependency on phone contact rows",
    async () => {
      assert.equal(await ownBirthDate(a), "");
      const count = async () =>
        withIdentity(
          a,
          null,
          async (c) =>
            (
              await c.query(
                "select count(*)::int n from app.user_private_contacts where user_id=$1",
                [a.id],
              )
            ).rows[0].n,
        );
      const before = await count();
      await save(a, "2000-02-29");
      assert.equal(await ownBirthDate(a), "2000-02-29");
      assert.equal(await count(), before);
    },
  );
  await check(
    "other users and administrators cannot read another account date",
    async () => {
      for (const who of [b, admin])
        assert.equal(
          await withIdentity(
            who,
            null,
            async (c) =>
              (
                await c.query(
                  "select birth_date from app.user_birth_dates where user_id=$1",
                  [a.id],
                )
              ).rowCount,
          ),
          0,
        );
    },
  );
  await check(
    "cross-account inserts and ownership changes are denied",
    async () => {
      await assert.rejects(
        withIdentity(b, null, (c) => setBirthDate(c, a, "1990-01-01")),
        denied,
      );
      await assert.rejects(
        withIdentity(a, null, (c) =>
          c.query(
            "update app.user_birth_dates set user_id=$1 where user_id=$2",
            [b.id, a.id],
          ),
        ),
        denied,
      );
      assert.equal(await ownBirthDate(a), "2000-02-29");
    },
  );
  await check(
    "anonymous and browser database roles have no date access",
    async () => {
      assert.equal(
        await withActor(
          null,
          null,
          async (c) =>
            (await c.query("select count(*)::int n from app.user_birth_dates"))
              .rows[0].n,
        ),
        0,
      );
      await assert.rejects(
        withActor(null, null, (c) => setBirthDate(c, a, "1990-01-01")),
        denied,
      );
      const grants = (
        await db.query(
          "select has_table_privilege('anon','app.user_birth_dates','select') a,has_table_privilege('authenticated','app.user_birth_dates','select') b",
        )
      ).rows[0];
      assert.equal(grants.a, false);
      assert.equal(grants.b, false);
    },
  );
  await check(
    "profile value can be changed and cleared without altering a contact",
    async () => {
      await save(a, "1990-07-04");
      assert.equal(await ownBirthDate(a), "1990-07-04");
      await save(a, "");
      assert.equal(await ownBirthDate(a), "");
    },
  );
  await check(
    "collection fills an empty profile but never overwrites a stored value",
    async () => {
      await collect("2000-02-29");
      await collect("1991-01-01");
      assert.equal(await ownBirthDate(a), "2000-02-29");
      await collect("9999-01-01");
      assert.equal(await ownBirthDate(a), "2000-02-29");
    },
  );
  await check(
    "concurrent first collections preserve one value with one attributed audit",
    async () => {
      await save(a, "");
      const audits = () =>
        withIdentity(
          admin,
          "Inspect synthetic birth-date audit",
          async (c) =>
            (
              await c.query(
                "select count(*)::int n from app.audit_events where actor_id=$1 and action='profile.birth_date.collected'",
                [a.id],
              )
            ).rows[0].n,
        );
      const before = await audits();
      await Promise.all([collect("1990-01-01"), collect("1991-01-01")]);
      assert.ok(["1990-01-01", "1991-01-01"].includes(await ownBirthDate(a)));
      assert.equal(await audits(), before + 1);
    },
  );
  await check("future dates fail the database constraint", async () => {
    await assert.rejects(
      save(a, "9999-01-01"),
      (e) => (e as { code: string }).code === "23514",
    );
  });
  await check(
    "forged support is rejected before private account data is reached",
    async () => {
      const context = {
        realActorId: admin.id,
        id: randomUUID(),
        authSessionId: randomUUID(),
      };
      await assert.rejects(
        withActor(
          a.id,
          "Synthetic support check",
          async (c) =>
            (await c.query("select count(*)::int n from app.user_birth_dates"))
              .rows[0].n,
          context,
        ),
        denied,
      );
      await assert.rejects(
        withActor(
          a.id,
          "Synthetic support check",
          (c) => setBirthDate(c, a, "1992-01-01"),
          context,
        ),
        denied,
      );
      const supported = {
        ...a,
        support: {
          id: context.id,
          realActorId: admin.id,
          realActorName: "Admin",
          expiresAt: "2099-01-01",
          reason: "Synthetic support check",
        },
      };
      assert.equal(await ownBirthDate(supported), "");
    },
  );
  await check(
    "activation is rechecked even with a previously active actor object",
    async () => {
      await db.query("update app.users set status='deactivated' where id=$1", [
        a.id,
      ]);
      try {
        assert.equal(await ownBirthDate(a), "");
        await assert.rejects(save(a, "1992-01-01"), denied);
      } finally {
        await db.query("update app.users set status='active' where id=$1", [
          a.id,
        ]);
      }
    },
  );
  await check(
    "public puller projection excludes stored date and private field names",
    async () => {
      const mine = await myPuller(a),
        card = await pullerProfile(mine.id);
      assert.ok(card);
      assert.ok(!JSON.stringify(card).includes(await ownBirthDate(a)));
      assert.ok(!("birth_date" in card));
      assert.ok(!("birthDate" in card));
    },
  );
  await writeFile(
    "../docs/evidence/private-birth-date-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        remoteServices: false,
        scope:
          "Private self-only birth dates; contacts unchanged; support/anonymous/cross-account denial; concurrent collection and public privacy",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Private profile birth-date checks passed: ${checks}.`);
} finally {
  await db.end();
  await pool().end();
}
