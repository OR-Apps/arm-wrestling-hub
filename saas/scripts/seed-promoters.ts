import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { promoterProfileSchema } from "../src/contracts/promoters";

// Opt-in local sample import creates public profiles only: no Auth accounts, memberships, ownership claims or emails.
const url = process.env.MIGRATION_DATABASE_URL;
try {
  if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error();
} catch {
  throw new Error(
    "Sample promoters require a valid local development database.",
  );
}
const entries = JSON.parse(
  await readFile("data/sample-promoters.json", "utf8"),
) as {
  slug: string;
  name: string;
  contactName: string;
  location: string;
  description: string;
  website: string;
  facebook: string;
  instagram: string;
  youtube: string;
  logoPath: string;
}[];
const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  await db.query("begin");
  await db.query(
    "select pg_advisory_xact_lock(hashtext('local-promoter-samples'))",
  );
  for (const row of entries) {
    promoterProfileSchema.parse({
      slug: row.slug,
      contactName: row.contactName,
      location: row.location,
      description: row.description,
      website: row.website,
      facebook: row.facebook,
      instagram: row.instagram,
      youtube: row.youtube,
      expectedRevision: 0,
      listed: true,
    });
    const existing = (
      await db.query(
        "select is_sample from app.promoter_profiles where slug=$1",
        [row.slug],
      )
    ).rows[0];
    if (existing) {
      if (!existing.is_sample)
        throw new Error("A sample slug collides with a managed profile.");
      continue;
    }
    const id = randomUUID();
    await db.query("insert into app.organizations(id,name) values($1,$2)", [
      id,
      row.name,
    ]);
    await db.query(
      "insert into app.promoter_profiles(organization_id,slug,contact_name,location,description,website,facebook,instagram,youtube,logo_path,listed,is_sample) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,true)",
      [
        id,
        row.slug,
        row.contactName,
        row.location,
        row.description,
        row.website,
        row.facebook,
        row.instagram,
        row.youtube,
        row.logoPath,
      ],
    );
  }
  // Existing Ozark demo workspace retains its original identity and access; profile setup is additive and idempotent.
  await db.query(
    "insert into app.promoter_profiles(organization_id,slug,description,listed) select id,'ozark-mountain-arm-wrestling','Community tournaments, strong competition, and a place for every puller.',true from app.organizations where id='00000000-0000-4000-8000-000000000001' and name='Ozark Mountain Arm Wrestling' on conflict do nothing",
  );
  await db.query("commit");
  console.log(
    `Local directory ready: ${entries.length} sample profiles; existing grants preserved. No emails sent.`,
  );
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  await db.end();
}
