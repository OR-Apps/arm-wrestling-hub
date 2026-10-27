import pg from "pg";

// Synthetic organizer workspaces are local-only; this script refuses hosted databases.
const connectionString = process.env.MIGRATION_DATABASE_URL;
if (
  !connectionString ||
  !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname)
)
  throw new Error("Local seed refuses a hosted database.");
const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query("begin");
  const admins = await client.query(
    "select id from app.users where is_platform_admin and status='active' order by created_at limit 2",
  );
  if (admins.rowCount !== 2)
    throw new Error("Bootstrap the two administrators before seeding.");
  for (const [id, name, owner] of [
    [
      "00000000-0000-4000-8000-000000000001",
      "Ozark Mountain Arm Wrestling",
      admins.rows[0].id,
    ],
    [
      "00000000-0000-4000-8000-000000000002",
      "Texas Arm Wrestling · local test workspace",
      admins.rows[1].id,
    ],
  ]) {
    await client.query(
      "insert into app.organizations(id,name) values($1,$2) on conflict do nothing",
      [id, name],
    );
    await client.query(
      "insert into app.organization_memberships(organization_id,user_id,role) values($1,$2,'owner') on conflict do nothing",
      [id, owner],
    );
  }
  await client.query("commit");
  console.log("Two synthetic local organizer workspaces are ready.");
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
