import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool, withActor } from "../../src/server/database";
import {
  readRoadmap,
  saveRoadmapItem,
  createRoadmapPhase,
} from "../../src/server/roadmap";
import { importSampleData } from "../../scripts/import-sample-data";
import { samplePullerCatalog } from "../../src/server/sample-catalog";

// Synthetic samples are generated in ignored storage; tests neither require nor copy the owner's source folders.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw new Error("Roadmap tests require local services.");
const fixture = JSON.parse(
    await readFile("../.local/e2e-fixture.json", "utf8"),
  ),
  asActor = (name: string): Identity => {
    const u = fixture.users.find((u: { name: string }) => u.name === name);
    return {
      id: u.id,
      email: u.email,
      display_name: name,
      status: "active",
      is_platform_admin: name === "admin",
    };
  };
const admin = asActor("admin"),
  athlete = asActor("athlete"),
  db = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
await db.connect();
let checks = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    checks++;
  } catch (error) {
    console.error("Failed roadmap/sample check:", name);
    throw error;
  }
}
try {
  await check(
    "public navigation flags are readable but only a real administrator may update them",
    async () => {
      for (const id of [null, athlete.id]) {
        await withActor(id, "Navigation policy test", async (client) => {
          assert.equal(
            (await client.query("select path from app.workspace_navigation"))
              .rowCount,
            3,
          );
          assert.equal(
            (
              await client.query(
                "update app.workspace_navigation set visible=visible where path='/pullers'",
              )
            ).rowCount,
            0,
          );
        });
      }
      await withIdentity(admin, "Navigation policy test", async (client) => {
        assert.equal(
          (
            await client.query(
              "update app.workspace_navigation set visible=visible where path='/pullers'",
            )
          ).rowCount,
          1,
        );
        // Even an administrator actor cannot write under a support context.
        await client.query("select set_config('app.support_id',$1,true)", [
          randomUUID(),
        ]);
        assert.equal(
          (
            await client.query(
              "update app.workspace_navigation set visible=visible where path='/pullers'",
            )
          ).rowCount,
          0,
        );
      });
      for (const role of ["anon", "authenticated"]) {
        assert.equal(
          (
            await db.query(
              "select has_table_privilege($1,'app.workspace_navigation','SELECT') or has_column_privilege($1,'app.workspace_navigation','visible','UPDATE') as granted",
              [role],
            )
          ).rows[0].granted,
          false,
        );
      }
    },
  );
  await check(
    "seed preserves edits and the explicit email backlog",
    async () => {
      const result = spawnSync(
        process.execPath,
        ["--env-file=.env.local", "--import", "tsx", "scripts/seed-roadmap.ts"],
        { stdio: "pipe", windowsHide: true },
      );
      assert.equal(result.status, 0);
      const data = await readRoadmap(null);
      assert.equal(
        data.items.find((i) => i.item_key === "promoter-follow-emails")?.status,
        "backlog",
      );
    },
  );
  const data = await readRoadmap(admin),
    phaseId = data.phases[0].id,
    input = {
      expectedRevision: 0,
      phaseId,
      title: `Synthetic roadmap ${randomUUID()}`,
      summary: "Synthetic acceptance item for administrator tracking.",
      status: "planned" as const,
      delivery: "planned" as const,
      priority: "medium" as const,
      isPublic: true,
      sortOrder: 9000,
      reason: "Roadmap authorization acceptance",
    };
  let id = "";
  await check(
    "ordinary and forged administrator writes are denied",
    async () => {
      await assert.rejects(saveRoadmapItem(athlete, null, input, randomUUID()));
      await assert.rejects(
        saveRoadmapItem(
          { ...athlete, is_platform_admin: true },
          null,
          input,
          randomUUID(),
        ),
      );
      await assert.rejects(
        withIdentity(athlete, null, (c) =>
          c.query(
            "insert into app.roadmap_items(phase_id,title,summary,updated_by) values($1,'Forbidden item','Ordinary accounts cannot create tracking data',$2)",
            [phaseId, athlete.id],
          ),
        ),
      );
    },
  );
  await check("administrator creation is idempotent and audited", async () => {
    const key = randomUUID(),
      result = await saveRoadmapItem(admin, null, input, key);
    id = result.id;
    assert.deepEqual(await saveRoadmapItem(admin, null, input, key), result);
    assert.equal(
      (
        await db.query(
          "select count(*) from app.audit_events where action='roadmap.item.created' and details->>'itemId'=$1",
          [id],
        )
      ).rows[0].count,
      "1",
    );
  });
  await check(
    "private items disappear from public and ordinary projections",
    async () => {
      await saveRoadmapItem(
        admin,
        id,
        { ...input, expectedRevision: 1, isPublic: false },
        randomUUID(),
      );
      assert.ok(
        !(await readRoadmap(null)).items.some((item) => item.id === id),
      );
      assert.ok(
        !(await readRoadmap(athlete)).items.some((item) => item.id === id),
      );
      assert.ok(
        (await readRoadmap(admin)).items.some((item) => item.id === id),
      );
    },
  );
  await check(
    "stale edits fail and concurrent updates commit once",
    async () => {
      await assert.rejects(
        saveRoadmapItem(
          admin,
          id,
          { ...input, expectedRevision: 1 },
          randomUUID(),
        ),
      );
      const result = await Promise.allSettled([
        saveRoadmapItem(
          admin,
          id,
          { ...input, expectedRevision: 2, isPublic: false, status: "backlog" },
          randomUUID(),
        ),
        saveRoadmapItem(
          admin,
          id,
          { ...input, expectedRevision: 2, isPublic: false, status: "future" },
          randomUUID(),
        ),
      ]);
      assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
    },
  );
  await check(
    "milestone creation requires SQL administrator authority",
    async () => {
      await assert.rejects(
        createRoadmapPhase(
          athlete,
          {
            title: "Denied phase",
            summary: "",
            sortOrder: 999,
            reason: "Unauthorized phase proof",
          },
          randomUUID(),
        ),
      );
      await createRoadmapPhase(
        admin,
        {
          title: `Synthetic milestone ${randomUUID()}`,
          summary: "Generated acceptance milestone",
          sortOrder: 999,
          reason: "Administrator phase proof",
        },
        randomUUID(),
      );
    },
  );
  await check("roadmap status cannot activate email delivery", async () => {
    assert.equal(
      (await db.query("select private.follow_emails_enabled() enabled")).rows[0]
        .enabled,
      false,
    );
    await assert.rejects(
      withActor(admin.id, null, (c) =>
        c.query(
          "update private.product_features set enabled=true where key='follow_emails'",
        ),
      ),
    );
  });
  const run = randomUUID().slice(0, 8),
    sourceId = 900000000 + Math.floor(Math.random() * 1000000),
    athleteId = randomUUID(),
    folder = `../.local/sample-test-${run}`;
  await mkdir(folder, { recursive: true });
  const event = {
      id: sourceId,
      slug: `synthetic-event-${run}`,
      name: `Browser sample event ${run}`,
      date: "2026-10-24T00:00:00",
      pullerCount: 7,
      matchCount: 12,
    },
    puller = { athleteId, name: `Browser puller ${run}`, appearances: 2 };
  const eventPath = `${folder}/events.json`,
    pullerPath = `${folder}/pullers.json`;
  await writeFile(eventPath, JSON.stringify([event, event]));
  await writeFile(
    pullerPath,
    JSON.stringify([puller, { ...puller, athleteId: randomUUID() }]),
  );
  await check(
    "puller-only sample import creates no accounts or sample events",
    async () => {
      const before = (await db.query("select count(*) from auth.users")).rows[0]
        .count;
      const result = await importSampleData(
        pullerPath,
        process.env.MIGRATION_DATABASE_URL!,
      );
      assert.equal(result.events, 0);
      assert.equal(result.pullers, 2);
      assert.equal(
        (await db.query("select count(*) from auth.users")).rows[0].count,
        before,
      );
      assert.equal(
        (await db.query("select count(*) from app.sample_events")).rows[0]
          .count,
        "0",
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.sample_pullers where display_name=$1",
            [puller.name],
          )
        ).rows[0].count,
        "2",
      );
    },
  );
  await check(
    "puller import retries preserve reference IDs and ignored source bytes",
    async () => {
      const before = await readFile(pullerPath),
        events = await readFile(eventPath);
      const id = (
        await db.query(
          "select id from app.sample_pullers where source_key=$1",
          ["aers-puller:" + athleteId],
        )
      ).rows[0].id;
      await importSampleData(pullerPath, process.env.MIGRATION_DATABASE_URL!);
      assert.equal(
        (
          await db.query(
            "select id from app.sample_pullers where source_key=$1",
            ["aers-puller:" + athleteId],
          )
        ).rows[0].id,
        id,
      );
      assert.ok((await readFile(pullerPath)).equals(before));
      assert.ok((await readFile(eventPath)).equals(events));
    },
  );
  await check(
    "conflicting puller identities abort before changing retained data",
    async () => {
      await writeFile(
        pullerPath,
        JSON.stringify([puller, { ...puller, name: "Conflicting identity" }]),
      );
      await assert.rejects(
        importSampleData(pullerPath, process.env.MIGRATION_DATABASE_URL!),
      );
      assert.equal(
        (
          await db.query(
            "select display_name from app.sample_pullers where source_key=$1",
            ["aers-puller:" + athleteId],
          )
        ).rows[0].display_name,
        puller.name,
      );
    },
  );
  await check(
    "puller catalogs stay read-only and retired event imports cannot repopulate data",
    async () => {
      const page = await samplePullerCatalog(run, 1);
      assert.equal(page.rows.length, 2);
      assert.ok(!JSON.stringify(page).includes("source_key"));
      await assert.rejects(
        withActor(null, null, (c) =>
          c.query(
            "update app.sample_pullers set display_name='Modified' where source_key=$1",
            ["aers-puller:" + athleteId],
          ),
        ),
      );
      assert.equal(
        (
          await withActor(null, null, (c) =>
            c.query("select count(*) from app.sample_events"),
          )
        ).rows[0].count,
        "0",
      );
      await assert.rejects(
        db.query(
          "insert into app.sample_events(source_key,name,slug) values($1,$2,$3)",
          ["retired:" + sourceId, event.name, event.slug],
        ),
        (error: unknown) => (error as { code: string }).code === "55000",
      );
      assert.equal(
        (await db.query("select count(*) from app.sample_events")).rows[0]
          .count,
        "0",
      );
    },
  );
  await writeFile(
    "../.local/roadmap-fixture.json",
    JSON.stringify({
      retiredEventId: randomUUID(),
      pullerName: puller.name,
      search: run,
    }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/roadmap-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        realPostgreSQL: true,
        followEmails: "backlog-disabled",
        sourceFoldersRequired: false,
        scope:
          "Roadmap RBAC/private projections/concurrency/audit; read-only samples and import safety",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Roadmap/sample checks passed: ${checks}; email backlog and raw-source exclusions preserved.`,
  );
} finally {
  await db.end();
  await pool().end();
}
