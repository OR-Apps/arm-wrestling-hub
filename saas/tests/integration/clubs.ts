import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import {
  clubDetail,
  discoverClubs,
  writeClub,
  changeClubMembership,
  changeClubStatus,
  myClubs,
} from "../../src/server/clubs";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool, withActor } from "../../src/server/database";
import { clubInput } from "../fixtures/clubs";
import {
  clubWriteSchema,
  clubMembershipSchema,
  discoverySearchSchema,
} from "../../src/contracts/clubs";

// All data access uses the real restricted connection and synthetic accounts; cloud and owner/service application reads are refused.
for (const name of ["DATABASE_URL", "MIGRATION_DATABASE_URL", "SUPABASE_URL"])
  if (
    !["localhost", "127.0.0.1"].includes(new URL(process.env[name]!).hostname)
  )
    throw Error("Club tests require isolated local services.");
const fixture = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
);
const actor = (name: string): Identity => {
  const record = fixture.users.find(
    (user: { name: string }) => user.name === name,
  );
  if (!record?.email.endsWith("@example.invalid"))
    throw Error("Synthetic club fixture required.");
  return {
    ...record,
    display_name: name,
    status: "active",
    is_platform_admin: name === "admin",
  };
};
const a = actor("ownerA"),
  b = actor("ownerB"),
  athlete = actor("athlete"),
  admin = actor("admin"),
  prefix = `DEMO club ${randomUUID()}`;
let checks = 0,
  id = "",
  otherId = "";
const check = async (name: string, work: () => Promise<void>) => {
  try {
    await work();
    checks++;
  } catch (error) {
    console.error("Club check failed:", name);
    throw error;
  }
};
const denied = (error: unknown) =>
  (error as { code?: string }).code === "42501";
const status = (code: number) => (error: unknown) =>
  (error as { status?: number }).status === code;
const snapshot = async (who: Identity = a, club = id) => {
  const data = await clubDetail(club, who);
  assert(data);
  return data;
};
const revision = async () => (await snapshot()).club.revision;
const membership = async (
  who: Identity,
  input: Record<string, unknown>,
  requestId = randomUUID(),
) =>
  changeClubMembership(
    who,
    id,
    clubMembershipSchema.parse({
      expectedRevision: await revision(),
      ...input,
    }),
    requestId,
  );
const search = () =>
  discoverClubs(
    discoverySearchSchema.parse({
      kind: "club",
      text: prefix,
      center: { latitude: 38.1, longitude: -92.1 },
      bounds: null,
      radiusKm: null,
    }),
  );
const initial = clubWriteSchema.parse({ ...clubInput(), name: prefix });
// Operator access only changes/restores activation of the validated synthetic fixture; every assertion still uses app_runtime.
async function activate(who: Identity, active: boolean) {
  assert(who.email.endsWith("@example.invalid"));
  const operator = new pg.Client({
    connectionString: process.env.MIGRATION_DATABASE_URL,
  });
  await operator.connect();
  try {
    await operator.query("update app.users set status=$2 where id=$1", [
      who.id,
      active ? "active" : "deactivated",
    ]);
  } finally {
    await operator.end();
  }
}
try {
  await check(
    "any active account creates an immediately published club without promoter grants",
    async () => {
      const created = await writeClub(
        athlete,
        null,
        { ...initial, name: prefix + " athlete" },
        randomUUID(),
      );
      const own = await clubDetail(created.id, athlete);
      assert.equal(own?.club.status, "published");
      assert.equal(own?.membership?.role, "owner");
    },
  );
  await check(
    "private venue is available to the creator through its club scope",
    async () => {
      id = (await writeClub(a, null, initial, randomUUID())).id;
      const own = await snapshot();
      assert.equal(own.privateVenue?.address, initial.venue.address);
      assert.equal(own.permissions.owner, true);
    },
  );
  await check(
    "anonymous public card, roster and map exclude private venue/account identifiers",
    async () => {
      const data = await clubDetail(id, null);
      assert(data);
      assert.equal(data.privateVenue, null);
      assert.equal(data.club.address, null);
      assert.equal(data.club.location.latitude, 38.1);
      assert.equal(data.club.location.longitude, -92.1);
      const json = JSON.stringify(data);
      for (const privateValue of [
        initial.venue.address,
        initial.venue.instructions,
        a.id,
        "user_id",
        "owner_id",
        "cell_number",
        "birth_date",
      ])
        assert(!json.includes(privateValue));
      const result = await search();
      assert.equal(result.total, 2);
      assert(
        result.features.every(
          (point) => point.distanceMeters !== null && point.distanceMeters < 1,
        ),
      );
      assert(!JSON.stringify(result).includes(initial.venue.address));
    },
  );
  await check(
    "raw private venue reads enforce anonymous and cross-club RLS",
    async () => {
      assert.equal(
        (
          await withActor(null, null, (c) =>
            c.query("select * from app.club_private_venues where club_id=$1", [
              id,
            ]),
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await withIdentity(b, null, (c) =>
            c.query("select * from app.club_private_venues where club_id=$1", [
              id,
            ]),
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await withIdentity(a, null, (c) =>
            c.query("select * from app.club_private_venues where club_id=$1", [
              id,
            ]),
          )
        ).rowCount,
        1,
      );
    },
  );
  await check(
    "runtime cannot forge ownership or grant itself membership with raw writes",
    async () => {
      await assert.rejects(
        withIdentity(b, null, (c) =>
          c.query("update app.clubs set owner_id=$1 where id=$2", [b.id, id]),
        ),
        denied,
      );
      await assert.rejects(
        withIdentity(b, null, (c) =>
          c.query(
            "insert into app.club_memberships(club_id,user_id,role,status) values($1,$2,'owner','active')",
            [id, b.id],
          ),
        ),
        denied,
      );
    },
  );
  await check(
    "another promoter role and a forged platform-admin property grant no club authority",
    async () => {
      const foreign = { ...b, is_platform_admin: true };
      assert.equal((await snapshot(foreign)).permissions.manage, false);
      await assert.rejects(
        writeClub(
          foreign,
          id,
          { ...initial, expectedRevision: await revision() },
          randomUUID(),
        ),
        denied,
      );
    },
  );
  await check("request is pending and reveals no exact venue", async () => {
    await membership(athlete, {
      action: "request",
      message: "Synthetic introduction",
      confirmPublicMembership: true,
    });
    const pending = await snapshot(athlete);
    assert.equal(pending.membership?.status, "pending");
    assert.equal(pending.privateVenue, null);
    assert.equal(pending.requests.length, 0);
  });
  await check(
    "duplicate pending request is rejected without a second membership",
    async () => {
      await assert.rejects(
        membership(athlete, {
          action: "request",
          message: "",
          confirmPublicMembership: true,
        }),
        status(409),
      );
      assert.equal((await snapshot()).requests.length, 1);
    },
  );
  await check(
    "ordinary member cannot read the manager approval queue",
    async () => {
      assert.equal((await snapshot(b)).requests.length, 0);
      assert.equal(
        (
          await withIdentity(b, null, (c) =>
            c.query("select * from app.club_memberships where club_id=$1", [
              id,
            ]),
          )
        ).rowCount,
        0,
      );
    },
  );
  await check(
    "owner approval unlocks only this club's private venue",
    async () => {
      const request = (await snapshot()).requests[0];
      await membership(a, { action: "approve", membershipId: request.id });
      const approved = await snapshot(athlete);
      assert.equal(approved.membership?.status, "active");
      assert.equal(approved.privateVenue?.address, initial.venue.address);
      otherId = (
        await writeClub(
          b,
          null,
          { ...initial, name: prefix + " other" },
          randomUUID(),
        )
      ).id;
      assert.equal((await clubDetail(otherId, athlete))?.privateVenue, null);
    },
  );
  await check(
    "public approved roster contains public profile IDs, not Auth IDs",
    async () => {
      const data = await clubDetail(id, null);
      assert(data);
      assert.equal(data.members.length, 2);
      assert(
        data.members.every(
          (member) =>
            member.profileId !== a.id && member.profileId !== athlete.id,
        ),
      );
      assert(!JSON.stringify(data).includes(athlete.id));
    },
  );
  await check(
    "private venue changes cannot move public markers or change nearby distance/order",
    async () => {
      const before = (await search()).features;
      await writeClub(
        a,
        id,
        {
          ...initial,
          expectedRevision: await revision(),
          venue: {
            ...initial.venue,
            address: "Changed private fixture address",
            location: { latitude: -20, longitude: 130 },
          },
        },
        randomUUID(),
      );
      assert.deepEqual((await search()).features, before);
    },
  );
  await check(
    "removal revokes the next private read and the public roster entry",
    async () => {
      const target = (await snapshot()).members.find(
        (member) => member.role === "member",
      )!;
      await membership(a, { action: "remove", membershipId: target.id });
      assert.equal((await snapshot(athlete)).privateVenue, null);
      assert.equal((await snapshot(athlete)).membership?.status, "removed");
      assert.equal((await clubDetail(id, null))?.members.length, 1);
    },
  );
  await check(
    "membership IDs from another club cannot be approved in this club",
    async () => {
      await assert.rejects(
        membership(a, {
          action: "approve",
          membershipId: (await snapshot(b, otherId)).membership!.id,
        }),
        (error: unknown) => (error as { code?: string }).code === "P0002",
      );
    },
  );
  await check(
    "joining requires explicit public membership consent in the SQL boundary too",
    async () => {
      const expectedRevision = await revision();
      await assert.rejects(
        withIdentity(b, null, (c) =>
          c.query("select private.club_membership_command($1,$2)", [
            id,
            JSON.stringify({
              action: "request",
              expectedRevision,
              message: "",
              confirmPublicMembership: false,
            }),
          ]),
        ),
        (error: unknown) =>
          (error as { code: string }).code === "23514" &&
          (error as Error).message === "confirm_public_membership",
      );
    },
  );
  await check(
    "current club revisions guard simultaneous manager decisions",
    async () => {
      await membership(b, {
        action: "request",
        message: "Synthetic candidate",
        confirmPublicMembership: true,
      });
      const pending = (await snapshot()).requests[0],
        expectedRevision = await revision();
      const results = await Promise.allSettled(
        [a, admin].map((who) =>
          changeClubMembership(
            who,
            id,
            { action: "approve", membershipId: pending.id, expectedRevision },
            randomUUID(),
          ),
        ),
      );
      assert.equal(
        results.filter((result) => result.status === "fulfilled").length,
        1,
      );
      const failure = results.find(
        (result) => result.status === "rejected",
      ) as PromiseRejectedResult;
      assert.equal(failure.reason.message, "stale_revision");
    },
  );
  await check(
    "owner can appoint a manager, while managers cannot grant manager/owner authority",
    async () => {
      const target = (await snapshot(b)).membership!.id;
      await membership(a, { action: "make-manager", membershipId: target });
      assert.equal((await snapshot(b)).permissions.manage, true);
      assert.equal((await snapshot(b)).permissions.owner, false);
      await assert.rejects(
        membership(b, {
          action: "transfer-owner",
          membershipId: (await snapshot()).membership!.id,
        }),
        denied,
      );
    },
  );
  await check(
    "one receipt retry returns its original acknowledgement without repeating a mutation",
    async () => {
      const expectedRevision = await revision(),
        key = randomUUID(),
        input = { ...initial, expectedRevision };
      const first = await writeClub(a, id, input, key),
        second = await writeClub(a, id, input, key);
      assert.deepEqual(first, second);
      assert.equal(await revision(), expectedRevision + 1);
    },
  );
  await check(
    "SQL and browser approximate grid agree on negative half-grid boundaries",
    async () => {
      await writeClub(
        a,
        id,
        {
          ...initial,
          expectedRevision: await revision(),
          publicLocation: { latitude: -0.025, longitude: -92.125 },
        },
        randomUUID(),
      );
      const point = (await snapshot()).club.location;
      assert.equal(point.latitude, 0);
      assert.equal(point.longitude, -92.1);
    },
  );
  await check(
    "origin-independent worldwide viewport search handles the antimeridian",
    async () => {
      const pacific = clubWriteSchema.parse({
        ...initial,
        name: prefix + " Pacific",
        publicLocation: { latitude: -10, longitude: 179.9 },
      });
      const created = await writeClub(athlete, null, pacific, randomUUID());
      const result = await discoverClubs(
        discoverySearchSchema.parse({
          kind: "club",
          text: prefix,
          center: null,
          bounds: { west: 170, east: -170, south: -30, north: 30 },
          radiusKm: null,
        }),
      );
      assert.deepEqual(
        result.features.map((point) => point.id),
        [created.id],
      );
    },
  );
  await check(
    "exact public venue needs consent and then exposes only the deliberately public address",
    async () => {
      const exact = clubWriteSchema.parse({
        ...initial,
        name: prefix + " public venue",
        locationMode: "exact",
        confirmPublicVenue: true,
        publicLocation: initial.venue.location,
      });
      const created = await writeClub(athlete, null, exact, randomUUID()),
        data = await clubDetail(created.id, null);
      assert.equal(data?.club.address, initial.venue.address);
      assert.equal(data?.privateVenue, null);
      assert(!JSON.stringify(data).includes(initial.venue.instructions));
    },
  );
  await check(
    "owner cannot leave without assigning another active owner",
    async () => {
      await assert.rejects(membership(a, { action: "leave" }), status(409));
    },
  );
  await check(
    "administrator has audited cross-club management without becoming a member",
    async () => {
      const data = await snapshot(admin);
      assert.equal(data.permissions.owner, true);
      assert.equal(data.membership, null);
      assert(data.privateVenue);
      assert((await myClubs(admin, true)).some((club) => club.id === id));
    },
  );
  await check("ordinary managers see only their managed clubs", async () => {
    const managed = await myClubs(athlete, true);
    assert(!managed.some((club) => club.id === id));
    assert(managed.length >= 1);
  });
  await check(
    "archive hides public/private access while preserving memberships and allowing a member to leave",
    async () => {
      await membership(athlete, {
        action: "request",
        message: "Synthetic archived-member case",
        confirmPublicMembership: true,
      });
      await membership(a, {
        action: "approve",
        membershipId: (await snapshot()).requests[0].id,
      });
      await changeClubStatus(
        a,
        id,
        {
          action: "archive",
          expectedRevision: await revision(),
          confirmation: initial.name,
        },
        randomUUID(),
      );
      assert.equal(await clubDetail(id, null), null);
      assert.equal(await clubDetail(id, athlete), null);
      assert.equal((await clubDetail(id, b))?.permissions.manage, true);
      const own = (await myClubs(athlete)).find((club) => club.id === id)!;
      assert.equal(own.status, "archived");
      await changeClubMembership(
        athlete,
        id,
        { action: "leave", expectedRevision: own.revision },
        randomUUID(),
      );
      const manager = (await myClubs(b)).find((club) => club.id === id)!;
      await changeClubMembership(
        b,
        id,
        {
          action: "leave",
          expectedRevision: manager.revision,
        },
        randomUUID(),
      );
    },
  );
  await check(
    "restore is a private draft until the owner publishes again",
    async () => {
      await changeClubStatus(
        a,
        id,
        {
          action: "restore",
          expectedRevision: await revision(),
          confirmation: "",
        },
        randomUUID(),
      );
      assert.equal((await snapshot()).club.status, "draft");
      assert.equal(await clubDetail(id, null), null);
      await changeClubStatus(
        a,
        id,
        {
          action: "publish",
          expectedRevision: await revision(),
          confirmation: "",
        },
        randomUUID(),
      );
      assert(await clubDetail(id, null));
    },
  );
  await check(
    "deactivation revokes a member's private venue and public roster presence on the next read",
    async () => {
      await membership(b, {
        action: "request",
        message: "Synthetic activation case",
        confirmPublicMembership: true,
      });
      const request = (await snapshot()).requests.find(
        (item) => item.displayName === b.display_name,
      )!;
      assert(request);
      await membership(a, { action: "approve", membershipId: request.id });
      assert((await snapshot(b)).privateVenue);
      await activate(b, false);
      try {
        assert.equal((await clubDetail(id, b))?.privateVenue ?? null, null);
        assert(
          !(await snapshot()).members.some((item) => item.id === request.id),
        );
        await assert.rejects(membership(b, { action: "leave" }), denied);
      } finally {
        await activate(b, true);
      }
      assert((await snapshot(b)).privateVenue);
    },
  );
  await check(
    "an ineligible owner's club is excluded from anonymous detail and discovery without rewriting its records",
    async () => {
      const before = await revision();
      await activate(a, false);
      try {
        assert.equal(await clubDetail(id, null), null);
        assert(!(await search()).clubs.some((club) => club.id === id));
      } finally {
        await activate(a, true);
      }
      assert.equal(await revision(), before);
      assert(await clubDetail(id, null));
    },
  );
  await check(
    "ownership transfer retains one owner, demotes the former owner and grants no platform authority",
    async () => {
      await membership(a, {
        action: "transfer-owner",
        membershipId: (await snapshot(b)).membership!.id,
      });
      assert.equal((await snapshot(b)).membership!.role, "owner");
      assert.equal((await snapshot()).membership!.role, "manager");
      assert.equal(
        (await snapshot()).members.filter((item) => item.role === "owner")
          .length,
        1,
      );
      await assert.rejects(membership(b, { action: "leave" }), status(409));
      await membership(b, {
        action: "transfer-owner",
        membershipId: (await snapshot()).membership!.id,
      });
      assert.equal((await snapshot()).membership!.role, "owner");
      assert.equal((await snapshot(b)).membership!.role, "manager");
      assert.equal((await snapshot(b)).permissions.administer, false);
    },
  );
  await writeFile(
    "../docs/evidence/club-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        remoteServices: false,
        scope:
          "Independent club scope; public/precise venue separation; request/approval/revocation; actor and ownership guards; spatial bounds; deterministic idempotent commands",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Club security checks passed: ${checks}; local runtime only.`);
} finally {
  await pool().end();
}
