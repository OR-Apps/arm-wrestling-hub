import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

// Use real local Auth users and the non-owner runtime login; never run fixtures against hosted data.
const migration = process.env.MIGRATION_DATABASE_URL!,
  runtimeUrl = process.env.DATABASE_URL!,
  authUrl = process.env.SUPABASE_URL!;
for (const url of [migration, runtimeUrl, authUrl])
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("Security tests require isolated local services.");
const owner = new pg.Client({ connectionString: migration });
await owner.connect();
const runtime = new pg.Pool({ connectionString: runtimeUrl, max: 3 });
const auth = createClient(authUrl, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
type FixtureUser = {
  id: string;
  email: string;
  password: string;
  name: string;
};
const run = randomBytes(6).toString("hex");
const users: FixtureUser[] = [];
const orgA = randomUUID(),
  orgB = randomUUID();
let checks = 0;

// Every simulated request gets fresh transaction context and a guaranteed rollback on failure.
async function asActor<T>(
  actor: string | null,
  work: (client: pg.PoolClient) => Promise<T>,
  reason = "",
) {
  const client = await runtime.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('app.actor_id',$1,true),set_config('app.reason',$2,true)",
      [actor ?? "", reason],
    );
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
try {
  for (const name of ["ownerA", "ownerB", "athlete", "admin"]) {
    const email = `${name.toLowerCase()}-${run}@example.invalid`,
      password = randomBytes(24).toString("base64url");
    const created = await auth.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name, is_platform_admin: true },
    });
    assert.ok(created.data.user && !created.error);
    users.push({ id: created.data.user.id, email, password, name });
  }
  const [a, b, athlete, admin] = users;
  await owner.query(
    "insert into app.organizations(id,name) values($1,$2),($3,$4)",
    [
      orgA,
      `Security fixture Missouri ${run}`,
      orgB,
      `Security fixture Texas ${run}`,
    ],
  );
  await owner.query(
    "insert into app.organization_memberships(organization_id,user_id,role) values($1,$2,'owner'),($3,$4,'owner'),($3,$2,'scorekeeper')",
    [orgA, a.id, orgB, b.id],
  );
  await owner.query("update app.users set is_platform_admin=true where id=$1", [
    admin.id,
  ]);
  await owner.query(
    "insert into app.user_private_contacts(user_id,cell_number) values($1,$2),($3,$4)",
    [a.id, "+14175550101", b.id, "+12145550102"],
  );
  const identity = await runtime.query(
    "select rolname,rolsuper,rolbypassrls from pg_roles where rolname=current_user",
  );
  assert.equal(identity.rows[0].rolname, "app_runtime");
  assert.equal(identity.rows[0].rolsuper, false);
  assert.equal(identity.rows[0].rolbypassrls, false);
  checks++;
  const privateRows = await asActor(null, (client) =>
    client.query("select id from app.organizations"),
  );
  assert.equal(privateRows.rowCount, 0);
  checks++;
  const aRows = await asActor(a.id, (client) =>
    client.query("select id from app.organizations"),
  );
  assert.deepEqual(
    new Set(aRows.rows.map((row) => row.id)),
    new Set([orgA, orgB]),
  );
  checks++;
  const bRows = await asActor(b.id, (client) =>
    client.query("select id from app.organizations"),
  );
  assert.deepEqual(
    bRows.rows.map((row) => row.id),
    [orgB],
  );
  checks++;
  const privateContact = await asActor(b.id, (client) =>
    client.query(
      "select cell_number from app.user_private_contacts where user_id=$1",
      [a.id],
    ),
  );
  assert.equal(privateContact.rowCount, 0);
  checks++;
  await assert.rejects(
    asActor(athlete.id, (client) =>
      client.query("update app.users set is_platform_admin=true where id=$1", [
        athlete.id,
      ]),
    ),
    { code: "42501" },
  );
  checks++;
  const metadataAdmin = await asActor(athlete.id, (client) =>
    client.query("select is_platform_admin from app.users"),
  );
  assert.equal(metadataAdmin.rows[0].is_platform_admin, false);
  checks++;
  await assert.rejects(
    asActor(b.id, (client) =>
      client.query(
        "insert into app.promoter_applications(applicant_id,organization_name,description) values($1,$2,$3)",
        [a.id, "Forged organization", "Should never be created"],
      ),
    ),
    { code: "42501" },
  );
  checks++;
  const foreignUpdate = await asActor(b.id, (client) =>
    client.query(
      "update app.organizations set name='Wrong tenant' where id=$1",
      [orgA],
    ),
  );
  assert.equal(foreignUpdate.rowCount, 0);
  checks++;
  await assert.rejects(
    asActor(a.id, (client) =>
      client.query("update app.organizations set id=$1 where id=$2", [
        randomUUID(),
        orgA,
      ]),
    ),
    { code: "42501" },
  );
  checks++;
  const noElevation = await asActor(admin.id, (client) =>
    client.query("select id from app.organizations"),
  );
  assert.equal(noElevation.rowCount, 0);
  checks++;
  const elevation = await asActor(
    admin.id,
    (client) =>
      client.query("select id from app.organizations where id in ($1,$2)", [
        orgA,
        orgB,
      ]),
    "Explicit integration test administration",
  );
  assert.equal(elevation.rowCount, 2);
  checks++;
  const applicationId = (
    await asActor(athlete.id, (client) =>
      client.query(
        "insert into app.promoter_applications(applicant_id,organization_name,description) values($1,$2,$3) returning id",
        [
          athlete.id,
          `Reviewed fixture ${run}`,
          "Test approval creates exactly one owner",
        ],
      ),
    )
  ).rows[0].id;
  await assert.rejects(
    asActor(
      a.id,
      (client) =>
        client.query("select private.review_application($1,true)", [
          applicationId,
        ]),
      "Attempt unauthorized review",
    ),
    { code: "42501" },
  );
  checks++;
  const approvals = await Promise.all(
    [1, 2].map(() =>
      asActor(
        admin.id,
        (client) =>
          client.query("select private.review_application($1,true) as id", [
            applicationId,
          ]),
        "Concurrent approval characterization",
      ),
    ),
  );
  assert.equal(approvals[0].rows[0].id, approvals[1].rows[0].id);
  checks++;
  await assert.rejects(
    asActor(
      admin.id,
      (client) => client.query("update app.audit_events set reason='Tampered'"),
      "Attempt audit tampering",
    ),
    { code: "42501" },
  );
  checks++;
  await owner.query(
    "update app.organizations set status='suspended' where id=$1",
    [orgB],
  );
  assert.equal(
    (
      await asActor(b.id, (client) =>
        client.query("select id from app.organizations"),
      )
    ).rowCount,
    0,
  );
  checks++;
  await owner.query(
    "update app.organizations set status='active' where id=$1",
    [orgB],
  );
  await owner.query("update app.users set status='deactivated' where id=$1", [
    b.id,
  ]);
  assert.equal(
    (
      await asActor(b.id, (client) =>
        client.query("select id from app.organizations"),
      )
    ).rowCount,
    0,
  );
  checks++;
  await owner.query("update app.users set status='active' where id=$1", [b.id]);
  await assert.rejects(
    asActor(a.id, async (client) => {
      await client.query("select private.actor_id()");
      throw new Error("forced rollback");
    }),
  );
  const cleared = await runtime.query("select private.actor_id() as id");
  assert.equal(cleared.rows[0].id, null);
  checks++;
  await Promise.all(
    users.flatMap((user) =>
      Array.from({ length: 3 }, () =>
        asActor(user.id, async (client) => {
          const result = await client.query("select private.actor_id() as id");
          assert.equal(result.rows[0].id, user.id);
        }),
      ),
    ),
  );
  checks++;
  await mkdir("../.local", { recursive: true, mode: 0o700 });
  await writeFile(
    "../.local/e2e-fixture.json",
    JSON.stringify({ users, orgA, orgB }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/foundation-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        failed: 0,
        databaseRole: "app_runtime",
        realPostgreSQL: true,
        limits:
          "Local foundation only; tournament/event scope and production restore testing remain later work.",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Real PostgreSQL security checks passed: ${checks}. Isolated browser fixtures written to ignored local storage.`,
  );
} finally {
  await runtime.end();
  await owner.end();
}
