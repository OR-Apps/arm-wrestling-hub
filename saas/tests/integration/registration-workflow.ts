import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { createTournament } from "../../src/server/tournaments";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { searchRegistrationAccounts } from "../../src/server/registration-accounts";
import { selfRegister } from "../../src/server/registration";
import { eventSnapshot, eventList } from "../../src/server/tournament-store";
import type { Identity } from "../../src/server/actor-context";
import { pool } from "../../src/server/database";
import { HttpError } from "../../src/server/http-errors";
import {
  createTournamentSchema,
  registrationSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";

// Every account/event is synthetic and loopback-only. Never use the owner's hosted pending account to test confirmation boundaries.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL", "SUPABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw Error("Registration workflow tests require local services.");
const base = JSON.parse(
  await readFile("../.local/tournament-fixture.json", "utf8"),
);
const identity = (user: {
  id: string;
  name: string;
  email: string;
}): Identity => ({
  id: user.id,
  display_name: user.name,
  email: user.email,
  status: "active",
  is_platform_admin: user.name === "admin",
});
const a = identity(
    base.users.find((u: { name: string }) => u.name === "ownerA"),
  ),
  b = identity(base.users.find((u: { name: string }) => u.name === "ownerB"));
const admin = identity(
    base.users.find((u: { name: string }) => u.name === "admin"),
  ),
  director = identity(
    base.users.find((u: { name: string }) => u.name === "director"),
  );
const db = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await db.connect();
const auth = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
let checks = 0;
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks++;
  } catch (error) {
    console.error("Failed registration workflow check:", name);
    throw error;
  }
}
const prefix = `RegistrationCase${randomBytes(4).toString("hex")}`;
async function newUser(suffix: string) {
  const name = `${prefix} ${suffix}`,
    email = `registration-${randomUUID()}@example.invalid`,
    password = randomBytes(24).toString("base64url");
  const { data, error } = await auth.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // Simulate an older signup client; its obsolete private preference must not hide new profiles.
    user_metadata: {
      display_name: name,
      puller_profile: { visibility: "private" },
    },
  });
  assert.ifError(error);
  const id = data.user!.id;
  const profile = (
    await db.query("select id from app.puller_profiles where user_id=$1", [id])
  ).rows[0].id as string;
  return { id, name, email, password, profile };
}
async function command(
  event: string,
  actor: Identity,
  value: TournamentCommand,
) {
  const s = await eventSnapshot(event, actor);
  const result = await runTournamentCommand(
    actor,
    event,
    s.tournament.revision,
    value,
    randomUUID(),
  );
  return result as typeof result & Record<string, unknown>;
}
async function makeEvent(
  name: string,
  visibility: "private" | "public" = "private",
  org = base.orgA,
  actor = a,
) {
  const input = createTournamentSchema.parse({
    organizationId: org,
    name: `${prefix} ${name}`,
    startsAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    timeZone: "America/Chicago",
    seedDefaults: false,
    visibility,
  });
  return { id: (await createTournament(actor, input, randomUUID())).id, input };
}
const rules = {
  name: "Workflow Open",
  category: "Open" as const,
  skill: "Open" as const,
  weightUnit: "lb" as const,
};
const entry = (name: string, divisions: string[], other = {}) =>
  registrationSchema.parse({
    displayName: name,
    divisionIds: divisions,
    publicDisplay: true,
    ...other,
  });
const denied = (error: unknown) =>
  (error instanceof HttpError && [400, 404, 409, 412].includes(error.status)) ||
  ["42501", "P0002"].includes((error as { code?: string }).code ?? "");
try {
  const target = await newUser("Account"),
    twin = await newUser("Account"),
    browserUser = await newUser("Browser"),
    pending = await newUser("Pending"),
    inactive = await newUser("Inactive"),
    banned = await newUser("Banned");
  await check(
    "legacy private signup metadata still creates a public profile",
    async () => {
      const created = await db.query(
        "select listed,private.puller_public(id) public from app.puller_profiles where user_id=$1",
        [target.id],
      );
      assert.equal(created.rows[0].listed, true);
      assert.equal(created.rows[0].public, true);
    },
  );
  // Only these freshly generated local rows are changed; there is no remote identity lookup or confirmation transition.
  await db.query("update auth.users set email_confirmed_at=null where id=$1", [
    pending.id,
  ]);
  await db.query("update app.users set status='deactivated' where id=$1", [
    inactive.id,
  ]);
  await db.query(
    "update auth.users set banned_until=now()+interval '1 day' where id=$1",
    [banned.id],
  );
  await db.query(
    "update app.puller_profiles set listed=false,nickname='Legacy nickname',state='Legacy state' where user_id=$1",
    [target.id],
  );
  await db.query(
    "update app.puller_profiles set listed=true,nickname='Public nickname',state='MO' where user_id=$1",
    [browserUser.id],
  );
  const event = await makeEvent("Private event"),
    foreign = await makeEvent("Other promoter", "private", base.orgB, b);
  await check(
    "empty drafts cannot open and do not publish on failure",
    async () => {
      const before = await eventSnapshot(event.id, a);
      await assert.rejects(
        command(event.id, a, {
          type: "registration.open",
          reason: "Open local acceptance event",
        }),
        denied,
      );
      const after = await eventSnapshot(event.id, a);
      assert.equal(after.tournament.status, "draft");
      assert.equal(after.tournament.published_at, null);
      assert.equal(after.tournament.revision, before.tournament.revision);
    },
  );
  await command(event.id, a, {
    type: "division.create",
    division: { ...rules, capacity: 2 },
    arms: ["Right", "Left"],
  });
  await check(
    "cross-promoter, ordinary and forged-authority searches are denied",
    async () => {
      for (const actor of [
        b,
        identity(target),
        { ...b, is_platform_admin: true },
      ])
        await assert.rejects(
          searchRegistrationAccounts(actor, event.id, {
            query: prefix,
            offset: 0,
          }),
          denied,
        );
      await assert.rejects(
        searchRegistrationAccounts(a, foreign.id, { query: prefix, offset: 0 }),
        denied,
      );
    },
  );
  await check(
    "name search returns public profile details with opaque identities and no private contacts",
    async () => {
      const result = await searchRegistrationAccounts(a, event.id, {
        query: prefix,
        offset: 0,
      });
      assert.equal(result.accounts.length, 3);
      assert.equal(new Set(result.accounts.map((u) => u.selectionId)).size, 3);
      assert.equal(
        result.accounts.filter((u) => u.displayName === target.name).length,
        2,
      );
      const publicRow = result.accounts.find(
        (u) => u.selectionId === target.profile,
      )!;
      assert.equal(publicRow.nickname, "Legacy nickname");
      assert.equal(publicRow.state, "Legacy state");
      assert.equal(
        result.accounts.find((u) => u.selectionId === browserUser.profile)!
          .nickname,
        "Public nickname",
      );
      const text = JSON.stringify(result);
      for (const secret of [
        target.id,
        target.email,
        "user_id",
        "cell_number",
        "birth_date",
      ])
        assert.ok(!text.includes(secret));
      // Synthetic inactive, unconfirmed and banned accounts remain outside public profiles and staff search.
      for (const unavailable of [pending, inactive, banned]) {
        const allowed = await db.query(
          "select private.puller_public($1) allowed",
          [unavailable.profile],
        );
        assert.equal(allowed.rows[0].allowed, false);
        assert.equal(
          result.accounts.some(
            (item) => item.selectionId === unavailable.profile,
          ),
          false,
        );
      }
      assert.equal(
        (
          await searchRegistrationAccounts(a, event.id, {
            query: "%%%%",
            offset: 0,
          })
        ).accounts.length,
        0,
      );
    },
  );
  await command(event.id, a, {
    type: "staff",
    userId: director.id,
    role: "director",
    status: "active",
    reason: "Assign synthetic registration director",
  });
  await check(
    "registration managers search names but directors do not gain publication permission",
    async () => {
      assert.ok(
        (
          await searchRegistrationAccounts(director, event.id, {
            query: prefix,
            offset: 0,
          })
        ).accounts.length > 0,
      );
      await assert.rejects(
        command(event.id, director, {
          type: "registration.open",
          reason: "Director publication attempt",
        }),
        denied,
      );
    },
  );
  await check(
    "publish and open is atomic, revisioned and safely replayed after later closure",
    async () => {
      const before = await eventSnapshot(event.id, a),
        key = randomUUID(),
        op = {
          type: "registration.open" as const,
          reason: "Reviewed classes and registration settings",
        };
      const result = await runTournamentCommand(
        a,
        event.id,
        before.tournament.revision,
        op,
        key,
      );
      let after = await eventSnapshot(event.id, a);
      assert.equal(after.tournament.status, "registration_open");
      assert.ok(after.tournament.published_at);
      assert.equal(after.tournament.revision, before.tournament.revision + 1);
      assert.deepEqual(
        await runTournamentCommand(
          a,
          event.id,
          before.tournament.revision,
          op,
          key,
        ),
        result,
      );
      await command(event.id, a, {
        type: "status",
        status: "registration_closed",
        reason: "Close after reviewed registration period",
      });
      await runTournamentCommand(
        a,
        event.id,
        before.tournament.revision,
        op,
        key,
      );
      after = await eventSnapshot(event.id, a);
      assert.equal(after.tournament.status, "registration_closed");
      await assert.rejects(
        runTournamentCommand(
          a,
          event.id,
          before.tournament.revision,
          op,
          randomUUID(),
        ),
        denied,
      );
      await command(event.id, a, op);
    },
  );
  const state = await eventSnapshot(event.id, a),
    right = state.divisions.find((d) => d.arm === "Right")!.id,
    left = state.divisions.find((d) => d.arm === "Left")!.id;
  await check(
    "display consent and mixed identities fail without creating a linked competitor",
    async () => {
      await assert.rejects(
        command(event.id, a, {
          type: "registration.account",
          accountProfileId: target.profile,
          registration: entry(target.name, [right], { publicDisplay: false }),
        }),
        denied,
      );
      await assert.rejects(
        command(event.id, a, {
          type: "registration.account",
          accountProfileId: target.profile,
          registration: entry(target.name, [right], {
            participantId: randomUUID(),
          }),
        }),
        denied,
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from app.event_participants where tournament_id=$1",
            [event.id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  let targetParticipant = "";
  await check(
    "staff-added accounts reuse identity for both arms and later self-registration",
    async () => {
      const result = await command(event.id, director, {
        type: "registration.account",
        accountProfileId: target.profile,
        registration: entry(target.name, [right, left], { weight: 150 }),
      });
      targetParticipant = String(result.participantId);
      assert.equal(
        (
          await db.query(
            "select user_id from app.event_participants where id=$1",
            [targetParticipant],
          )
        ).rows[0].user_id,
        target.id,
      );
      assert.equal(
        (await eventSnapshot(event.id, a)).entries.filter(
          (e) => e.participant_id === targetParticipant,
        ).length,
        2,
      );
      await assert.rejects(
        command(event.id, a, {
          type: "registration.account",
          accountProfileId: target.profile,
          registration: entry(target.name, [right, left], { weight: 150 }),
        }),
        denied,
      );
      assert.ok(
        (await eventList(identity(target))).some((t) => t.id === event.id),
      );
      assert.equal(
        (await eventSnapshot(event.id, a)).participants.find(
          (p) => p.id === targetParticipant,
        )!.account_linked,
        true,
      );
    },
  );
  await check(
    "entrant tournament lists omit creator account identifiers",
    async () => {
      const listed = await eventList(identity(target)),
        item = listed.find((t) => t.id === event.id)!;
      assert.ok(item);
      assert.equal(item.viewer_has_registration, true);
      assert.equal(item.viewer_is_staff, false);
      assert.equal(item.viewer_entry_count, 2);
      // The event's creator is another account; entrants need display fields, not that person's global Auth identifier.
      assert.ok(!("created_by" in item));
      assert.ok(!JSON.stringify(listed).includes(a.id));
    },
  );
  await check(
    "a same-name guest stays separate and waitlist statuses appear in the linked user's own view",
    async () => {
      const guest = await command(event.id, a, {
        type: "registration.assisted",
        registration: entry(target.name, [right, left]),
      });
      assert.notEqual(guest.participantId, targetParticipant);
      await command(event.id, a, {
        type: "registration.account",
        accountProfileId: browserUser.profile,
        registration: entry(browserUser.name, [right, left]),
      });
      const own = await eventSnapshot(event.id, identity(browserUser));
      assert.equal(own.ownedRegistrationOnly, true);
      assert.equal(own.participants.length, 1);
      assert.equal(own.entries.length, 2);
      assert.ok(own.entries.every((e) => e.status === "waitlisted"));
      assert.equal(own.brackets.length, 0);
      assert.equal(own.staff.length, 0);
      assert.equal(own.permissions.length, 0);
      for (const value of [
        targetParticipant,
        target.id,
        browserUser.id,
        "birth_date",
        "guardian_name",
        "cell_number",
      ])
        assert.ok(!JSON.stringify(own).includes(value));
      await assert.rejects(
        eventSnapshot(event.id, identity(browserUser), true),
        denied,
      );
      await assert.rejects(eventSnapshot(event.id, b), denied);
      await assert.rejects(
        selfRegister(
          identity(browserUser),
          event.id,
          own.tournament.revision,
          entry(browserUser.name, [right]),
          randomUUID(),
        ),
        denied,
      );
    },
  );
  await check(
    "existing-account selection does not create promoter roles or copy eligibility across events",
    async () => {
      await command(foreign.id, b, {
        type: "division.create",
        division: rules,
        arms: ["Right", "Left"],
      });
      await command(foreign.id, b, {
        type: "registration.open",
        reason: "Open second promoter registration",
      });
      const otherState = await eventSnapshot(foreign.id, b),
        division = otherState.divisions[0].id;
      const result = await command(foreign.id, b, {
        type: "registration.account",
        accountProfileId: target.profile,
        registration: entry(target.name, [division]),
      });
      assert.notEqual(result.participantId, targetParticipant);
      assert.equal(
        (
          await db.query(
            "select weight from app.participant_private where participant_id=$1",
            [result.participantId],
          )
        ).rows[0].weight,
        null,
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from app.organization_memberships where user_id=$1",
            [target.id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await check(
    "an account deactivated after selection is rechecked at commit",
    async () => {
      await db.query("update app.users set status='deactivated' where id=$1", [
        twin.id,
      ]);
      await assert.rejects(
        command(event.id, a, {
          type: "registration.account",
          accountProfileId: twin.profile,
          registration: entry(twin.name, [right]),
        }),
        denied,
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from app.event_participants where tournament_id=$1 and user_id=$2",
            [event.id, twin.id],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await check(
    "expired deadlines block both atomic and legacy registration opening",
    async () => {
      const expiredInput = createTournamentSchema.parse({
        ...event.input,
        name: `${prefix} Expired`,
        registrationClosesAt: new Date(Date.now() - 86400000).toISOString(),
      });
      const expired = (await createTournament(a, expiredInput, randomUUID()))
        .id;
      await command(expired, a, {
        type: "division.create",
        division: rules,
        arms: ["Right"],
      });
      await assert.rejects(
        command(expired, a, {
          type: "registration.open",
          reason: "Attempt expired opening",
        }),
        denied,
      );
      await command(expired, a, {
        type: "status",
        status: "published",
        reason: "Publish expired-deadline fixture",
      });
      await assert.rejects(
        command(expired, a, {
          type: "status",
          status: "registration_open",
          reason: "Attempt legacy expired opening",
        }),
        denied,
      );
    },
  );
  await check(
    "staff and self-registration races keep one identity and reject stale work",
    async () => {
      const publicEvent = await makeEvent("Concurrent public event", "public");
      await command(publicEvent.id, a, {
        type: "division.create",
        division: rules,
        arms: ["Right", "Left"],
      });
      await command(publicEvent.id, a, {
        type: "registration.open",
        reason: "Open concurrent entry fixture",
      });
      const before = await eventSnapshot(publicEvent.id, a),
        r = before.divisions.find((d) => d.arm === "Right")!.id,
        l = before.divisions.find((d) => d.arm === "Left")!.id;
      const results = await Promise.allSettled([
        runTournamentCommand(
          a,
          publicEvent.id,
          before.tournament.revision,
          {
            type: "registration.account",
            accountProfileId: browserUser.profile,
            registration: entry(browserUser.name, [r]),
          },
          randomUUID(),
        ),
        selfRegister(
          identity(browserUser),
          publicEvent.id,
          before.tournament.revision,
          entry(browserUser.name, [l]),
          randomUUID(),
        ),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(results.filter((r) => r.status === "rejected").length, 1);
      const after = await eventSnapshot(publicEvent.id, a),
        missing = results[0].status === "fulfilled" ? l : r;
      await selfRegister(
        identity(browserUser),
        publicEvent.id,
        after.tournament.revision,
        entry(browserUser.name, [missing]),
        randomUUID(),
      );
      const final = await eventSnapshot(publicEvent.id, a);
      assert.equal(final.participants.length, 1);
      assert.equal(final.entries.length, 2);
    },
  );
  await check(
    "name lookup is paginated with distinct opaque selections",
    async () => {
      for (let index = 0; index < 22; index++)
        await newUser(`Paging${String(index).padStart(2, "0")}`);
      const first = await searchRegistrationAccounts(a, event.id, {
        query: `${prefix} Paging`,
        offset: 0,
      });
      const second = await searchRegistrationAccounts(a, event.id, {
        query: `${prefix} Paging`,
        offset: 20,
      });
      assert.equal(first.accounts.length, 20);
      assert.equal(first.hasMore, true);
      assert.equal(second.accounts.length, 2);
      assert.equal(second.hasMore, false);
      assert.equal(
        new Set(
          [...first.accounts, ...second.accounts].map(
            (account) => account.selectionId,
          ),
        ).size,
        22,
      );
    },
  );
  await check(
    "account registration requires the current waiver before creating an identity",
    async () => {
      const input = createTournamentSchema.parse({
        ...event.input,
        name: `${prefix} Waiver`,
        waiverText: "Synthetic participant waiver for local workflow checks.",
      });
      const waiverEvent = (await createTournament(a, input, randomUUID())).id;
      await command(waiverEvent, a, {
        type: "division.create",
        division: rules,
        arms: ["Right"],
      });
      await command(waiverEvent, a, {
        type: "registration.open",
        reason: "Open waiver registration fixture",
      });
      const current = await eventSnapshot(waiverEvent, a),
        division = current.divisions[0].id;
      for (const flags of [{}, { waiverAccepted: true, waiverVersion: 999 }])
        await assert.rejects(
          command(waiverEvent, a, {
            type: "registration.account",
            accountProfileId: target.profile,
            registration: entry(target.name, [division], flags),
          }),
          denied,
        );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from app.event_participants where tournament_id=$1",
            [waiverEvent],
          )
        ).rows[0].n,
        0,
      );
      await command(waiverEvent, a, {
        type: "registration.account",
        accountProfileId: target.profile,
        registration: entry(target.name, [division], {
          waiverAccepted: true,
          waiverVersion: current.tournament.waiver_version,
        }),
      });
    },
  );
  await check(
    "started classes reject linked accounts without orphan identities while the other arm stays open",
    async () => {
      const locked = await makeEvent("Class locks", "public");
      await command(locked.id, a, {
        type: "division.create",
        division: rules,
        arms: ["Right", "Left"],
      });
      await command(locked.id, a, {
        type: "registration.open",
        reason: "Open locked class fixture",
      });
      const initial = await eventSnapshot(locked.id, a),
        r = initial.divisions.find((d) => d.arm === "Right")!.id,
        l = initial.divisions.find((d) => d.arm === "Left")!.id;
      await command(locked.id, a, {
        type: "registration.account",
        accountProfileId: browserUser.profile,
        registration: entry(browserUser.name, [r]),
      });
      await command(locked.id, a, {
        type: "registration.assisted",
        registration: entry("Synthetic lock opponent", [r]),
      });
      await command(locked.id, a, {
        type: "bracket.start",
        divisionId: r,
        reason: "Freeze the right arm class for acceptance",
      });
      await assert.rejects(
        command(locked.id, a, {
          type: "registration.account",
          accountProfileId: target.profile,
          registration: entry(target.name, [r]),
        }),
        denied,
      );
      assert.equal(
        (
          await db.query(
            "select count(*)::int n from app.event_participants where tournament_id=$1 and user_id=$2",
            [locked.id, target.id],
          )
        ).rows[0].n,
        0,
      );
      await command(locked.id, a, {
        type: "registration.account",
        accountProfileId: target.profile,
        registration: entry(target.name, [l]),
      });
    },
  );
  await check(
    "search throttles a scoped registration manager without limiting other managers",
    async () => {
      const rateUser = await newUser("RateManager"),
        rateActor = identity(rateUser);
      await command(event.id, a, {
        type: "staff",
        userId: rateUser.id,
        role: "director",
        status: "active",
        reason: "Assign isolated search throttle fixture",
      });
      for (let index = 0; index < 60; index++)
        await searchRegistrationAccounts(rateActor, event.id, {
          query: prefix,
          offset: 0,
        });
      await assert.rejects(
        searchRegistrationAccounts(rateActor, event.id, {
          query: prefix,
          offset: 0,
        }),
        (error) => error instanceof HttpError && error.status === 429,
      );
      assert.ok(
        (
          await searchRegistrationAccounts(a, event.id, {
            query: prefix,
            offset: 0,
          })
        ).accounts.length > 0,
      );
    },
  );
  await check(
    "registration lookup functions have no browser-role execution grants",
    async () => {
      const grants = (
        await db.query(
          "select has_function_privilege('anon','private.search_registration_accounts(uuid,text,integer)','execute') a,has_function_privilege('authenticated','private.registration_account_identity(uuid,uuid,text,boolean)','execute') b",
        )
      ).rows[0];
      assert.equal(grants.a, false);
      assert.equal(grants.b, false);
    },
  );
  await check(
    "revoked event directors lose account search without relying on a changed event revision",
    async () => {
      await command(event.id, a, {
        type: "staff",
        userId: director.id,
        role: "director",
        status: "revoked",
        reason: "Revoke synthetic registration director",
      });
      await assert.rejects(
        searchRegistrationAccounts(director, event.id, {
          query: prefix,
          offset: 0,
        }),
        denied,
      );
      assert.ok(
        (
          await searchRegistrationAccounts(admin, event.id, {
            query: prefix,
            offset: 0,
          })
        ).accounts.length > 0,
      );
    },
  );
  await writeFile(
    "../.local/registration-workflow-fixture.json",
    JSON.stringify({
      prefix,
      privateEventId: event.id,
      privateEventName: `${prefix} Private event`,
      users: base.users,
      target: browserUser,
    }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/registration-workflow-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        failed: 0,
        realPostgreSQL: true,
        scope:
          "Local registration publication, scoped account names/links, own private summaries, concurrency and unchanged permissions",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Tournament registration workflow checks passed: ${checks}; synthetic local fixtures only.`,
  );
} finally {
  await db.end();
  await pool().end();
}
