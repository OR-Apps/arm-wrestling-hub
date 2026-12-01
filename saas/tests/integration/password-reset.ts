import assert from "node:assert/strict";
import pg from "pg";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

// Exercise real PostgreSQL grants and ticket expiry with rollback-only synthetic records.
const connectionString = process.env.MIGRATION_DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname))
  throw Error("Local database required");
const db = new pg.Client({ connectionString });
await db.connect();
try {
  const fixture = JSON.parse(
    await readFile("../.local/e2e-fixture.json", "utf8"),
  );
  const target = fixture.users.find(
    (u: { name: string }) => u.name === "athlete",
  ).id;
  await db.query("begin");
  for (const role of ["anon", "authenticated", "app_runtime"]) {
    const grants = await db.query(
      "select has_function_privilege($1,'public.claim_direct_password_reset(text)','EXECUTE') as claim,has_table_privilege($1,'private.password_reset_handoffs','SELECT') as peek",
      [role],
    );
    assert.deepEqual(grants.rows[0], { claim: false, peek: false });
  }
  const hash = randomBytes(32).toString("hex");
  await db.query(
    "insert into private.password_reset_handoffs(subject,digest,administrator,admin_session,version,verifier,expires_at) values($1,$2,$1,gen_random_uuid(),1,'local-test-verifier',now()-interval '1 minute')",
    [target, hash],
  );
  assert.equal(
    (
      await db.query("select * from private.claim_email_password_reset($1)", [
        hash,
      ])
    ).rowCount,
    0,
  );
  await db.query(
    "update private.password_reset_handoffs set expires_at=now()+interval '1 minute',version=(select authority_version from app.users where id=$1) where subject=$1",
    [target],
  );
  assert.equal(
    (
      await db.query("select * from private.claim_email_password_reset($1)", [
        hash,
      ])
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await db.query("select * from private.claim_email_password_reset($1)", [
        hash,
      ])
    ).rowCount,
    0,
  );
  console.log("Password reset grants, expiry and one-use redemption passed.");
} finally {
  await db.query("rollback");
  await db.end();
}
