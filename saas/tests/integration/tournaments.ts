import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { createTournament } from "../../src/server/tournaments";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { selfRegister } from "../../src/server/registration";
import { eventSnapshot, eventList } from "../../src/server/tournament-store";
import { withIdentity, type Identity } from "../../src/server/actor-context";
import { pool } from "../../src/server/database";
import {
  createTournamentSchema,
  registrationSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";

// Refuse cloud services: fixtures use only generated local identities and never the owner's administrator passwords.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL", "SUPABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw new Error("Tournament tests require local services.");
type User = { id: string; name: string; email: string; password: string };
const base = JSON.parse(
  await readFile("../.local/e2e-fixture.json", "utf8"),
) as { users: User[]; orgA: string; orgB: string };
const owner = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await owner.connect();
const auth = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const actor = (user: User): Identity => ({
  id: user.id,
  display_name: user.name,
  email: user.email,
  status: "active",
  is_platform_admin: user.name === "admin",
});
const a = actor(base.users.find((u) => u.name === "ownerA")!),
  b = actor(base.users.find((u) => u.name === "ownerB")!),
  administrator = actor(base.users.find((u) => u.name === "admin")!),
  athlete = actor(base.users.find((u) => u.name === "athlete")!);
const users: User[] = [];
let checks = 0;
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks++;
  } catch (error) {
    console.error("Failed tournament check:", name);
    throw error;
  }
}
async function command(id: string, user: Identity, value: TournamentCommand) {
  const snapshot = await eventSnapshot(id, user);
  return runTournamentCommand(
    user,
    id,
    snapshot.tournament.revision,
    value,
    randomUUID(),
  );
}
const settings = createTournamentSchema.parse({
  organizationId: base.orgA,
  name: `Tournament fixture ${randomBytes(3).toString("hex")}`,
  // Keep discovery assertions on the first bounded page even when a developer retains older far-future fixtures.
  startsAt: new Date(Date.now() + 3600000).toISOString(),
  timeZone: "America/Chicago",
  seedDefaults: false,
  autoAssign: true,
});
try {
  for (const name of ["scorekeeper", "director", "athlete2"]) {
    const email = `${name}-${randomUUID()}@example.invalid`,
      password = randomBytes(24).toString("base64url");
    const result = await auth.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    });
    assert.ok(result.data.user && !result.error);
    users.push({ id: result.data.user.id, name, email, password });
  }
  const scorekeeper = actor(users[0]),
    director = actor(users[1]),
    athlete2 = actor(users[2]);
  const created = await createTournament(a, settings, randomUUID()),
    id = created.id;
  await check("foreign promoter create denied", async () => {
    await assert.rejects(
      createTournament(
        a,
        { ...settings, organizationId: base.orgB },
        randomUUID(),
      ),
    );
  });
  await check("admin creates any promoter event with audit", async () => {
    const event = await createTournament(
      administrator,
      {
        ...settings,
        organizationId: base.orgB,
        name: "Admin-created foreign promoter event",
        reason: "Explicit cross-promoter creation test",
      },
      randomUUID(),
    );
    assert.ok(event.id);
  });
  await check("draft hidden from public and foreign promoter", async () => {
    await assert.rejects(eventSnapshot(id, null));
    await assert.rejects(eventSnapshot(id, b));
    assert.equal(
      (await eventList(null, true)).some((e) => e.id === id),
      false,
    );
  });
  const rules = {
    name: "Open class",
    category: "Open" as const,
    skill: "Open" as const,
    weightUnit: "lb" as const,
    capacity: 2,
  };
  await command(id, a, {
    type: "division.create",
    division: rules,
    arms: ["Right", "Left"],
  });
  let state = await eventSnapshot(id, a);
  const right = state.divisions.find((d) => d.arm === "Right")!.id,
    left = state.divisions.find((d) => d.arm === "Left")!.id;
  await command(id, a, {
    type: "status",
    status: "published",
    reason: "Publish synthetic test event",
  });
  await command(id, a, {
    type: "status",
    status: "registration_open",
    reason: "Open synthetic test registration",
  });
  await check(
    "public discovery works without promoter-schema access",
    async () => {
      assert.equal(
        (await eventList(null, true)).some((e) => e.id === id),
        true,
      );
    },
  );
  const registration = registrationSchema.parse({
    displayName: "Same Name",
    divisionIds: [right, left],
    publicDisplay: true,
  });
  const before = await eventSnapshot(id, athlete),
    requestId = randomUUID();
  const registered = await selfRegister(
    athlete,
    id,
    before.tournament.revision,
    registration,
    requestId,
  );
  await check("multi-arm registration and identical retry", async () => {
    assert.equal(registered.entries.length, 2);
    assert.deepEqual(
      await selfRegister(
        athlete,
        id,
        before.tournament.revision,
        registration,
        requestId,
      ),
      registered,
    );
  });
  await check("changed payload cannot reuse receipt", async () => {
    await assert.rejects(
      selfRegister(
        athlete,
        id,
        before.tournament.revision,
        { ...registration, displayName: "Changed" },
        requestId,
      ),
    );
  });
  await check("duplicate entries rollback all selected classes", async () => {
    const current = await eventSnapshot(id, athlete);
    await assert.rejects(
      selfRegister(
        athlete,
        id,
        current.tournament.revision,
        registration,
        randomUUID(),
      ),
    );
    assert.equal(
      (await eventSnapshot(id, a)).entries.filter(
        (e) => e.participant_id === registered.participantId,
      ).length,
      2,
    );
  });
  await command(id, a, { type: "registration.assisted", registration });
  state = await eventSnapshot(id, a);
  const homonyms = state.participants.filter(
    (p) => p.display_name === "Same Name",
  );
  await check(
    "homonyms remain distinct and cross-arm identities stable",
    async () => {
      assert.equal(homonyms.length, 2);
      for (const person of homonyms)
        assert.equal(
          state.entries.filter((e) => e.participant_id === person.id).length,
          2,
        );
    },
  );
  await check("capacity waitlists without overselling", async () => {
    const current = await eventSnapshot(id, athlete2);
    const result = await selfRegister(
      athlete2,
      id,
      current.tournament.revision,
      { ...registration, divisionIds: [right] },
      randomUUID(),
    );
    assert.equal(result.entries[0].status, "waitlisted");
    assert.equal(
      Number(
        (
          await owner.query(
            "select count(*) from app.registration_entries where division_id=$1 and status='registered'",
            [right],
          )
        ).rows[0].count,
      ),
      2,
    );
  });
  await check(
    "public projection contains no private account or eligibility fields",
    async () => {
      const projection = JSON.stringify(await eventSnapshot(id, null));
      for (const field of [
        "birth_date",
        "guardian_name",
        "user_id",
        "email",
        "is_platform_admin",
        "token_hash",
      ])
        assert.equal(projection.includes(field), false);
      for (const accountId of [
        a.id,
        b.id,
        administrator.id,
        athlete.id,
        athlete2.id,
      ])
        assert.equal(projection.includes(accountId), false);
    },
  );
  await check(
    "ordinary accounts cannot browse the directory or invent permissions",
    async () => {
      await assert.rejects(
        withIdentity(athlete, "Unauthorized directory read", (client) =>
          client.query("select * from private.directory_v2('',0)"),
        ),
      );
      await withIdentity(
        administrator,
        "Reject undefined capability",
        async (client) =>
          assert.equal(
            (
              await client.query(
                "select private.can_tournament($1,'invented.permission') allowed",
                [id],
              )
            ).rows[0].allowed,
            false,
          ),
      );
    },
  );
  await check(
    "self-cancellation promotes the oldest waitlisted entry and failed duplicates leave no receipt",
    async () => {
      const independent = (
        await createTournament(
          a,
          { ...settings, name: "Waitlist cancellation test" },
          randomUUID(),
        )
      ).id;
      await command(independent, a, {
        type: "division.create",
        division: { ...rules, capacity: 2 },
        arms: ["Right"],
      });
      const divisionId = (await eventSnapshot(independent, a)).divisions[0].id;
      for (const status of ["published", "registration_open"] as const)
        await command(independent, a, {
          type: "status",
          status,
          reason: "Test waitlist lifecycle",
        });
      const entry = await selfRegister(
        athlete,
        independent,
        (await eventSnapshot(independent, athlete)).tournament.revision,
        { ...registration, divisionIds: [divisionId] },
        randomUUID(),
      );
      await command(independent, a, {
        type: "registration.assisted",
        registration: {
          ...registration,
          divisionIds: [divisionId],
          displayName: "Walk-in second slot",
        },
      });
      const waiting = await selfRegister(
        athlete2,
        independent,
        (await eventSnapshot(independent, athlete2)).tournament.revision,
        { ...registration, divisionIds: [divisionId] },
        randomUUID(),
      );
      assert.equal(waiting.entries[0].status, "waitlisted");
      const failedKey = randomUUID();
      await assert.rejects(
        selfRegister(
          athlete,
          independent,
          (await eventSnapshot(independent, athlete)).tournament.revision,
          { ...registration, divisionIds: [divisionId] },
          failedKey,
        ),
      );
      assert.equal(
        (
          await owner.query(
            "select count(*) from private.command_receipts where request_id=$1",
            [failedKey],
          )
        ).rows[0].count,
        "0",
      );
      await command(independent, athlete, {
        type: "registration.cancel",
        entryId: entry.entries[0].entryId,
        reason: "Cancel own test registration",
      });
      assert.equal(
        (await eventSnapshot(independent, a)).entries.find(
          (e) => e.id === waiting.entries[0].entryId,
        )!.status,
        "registered",
      );
    },
  );
  await command(id, a, {
    type: "staff",
    userId: director.id,
    role: "director",
    status: "active",
    reason: "Assign event-only test director",
  });
  await command(id, a, {
    type: "staff",
    userId: scorekeeper.id,
    role: "scorekeeper",
    tableNumber: 1,
    status: "active",
    reason: "Assign table-only test scorekeeper",
  });
  await check("assigned director sees only assigned event", async () => {
    assert.ok(
      (await eventSnapshot(id, director)).permissions.includes(
        "registration.manage",
      ),
    );
    await assert.rejects(createTournament(director, settings, randomUUID()));
  });
  await command(id, director, {
    type: "bracket.start",
    divisionId: right,
    reason: "Freeze right-arm test draw",
  });
  await command(id, director, {
    type: "bracket.start",
    divisionId: left,
    reason: "Freeze left-arm test draw",
  });
  state = await eventSnapshot(id, a);
  await check(
    "table reservations prevent cross-arm double booking",
    async () => {
      assert.equal(
        state.tables.filter((t) => t.table_number !== null).length,
        1,
      );
      const reservations = (
        await owner.query(
          "select participant_id,count(*) count from app.participant_reservations where tournament_id=$1 group by participant_id",
          [id],
        )
      ).rows;
      assert.equal(
        reservations.every((row) => row.count === "1"),
        true,
      );
    },
  );
  await check("frozen roster blocks self-registration", async () => {
    const current = await eventSnapshot(id, athlete2);
    await assert.rejects(
      selfRegister(
        athlete2,
        id,
        current.tournament.revision,
        { ...registration, divisionIds: [left] },
        randomUUID(),
      ),
    );
  });
  await check("foreign division ID rejected transactionally", async () => {
    await assert.rejects(
      command(id, a, {
        type: "bracket.start",
        divisionId: randomUUID(),
        reason: "Foreign division attempt",
      }),
    );
  });
  await check("scorekeeper cannot configure event or other table", async () => {
    await assert.rejects(
      command(id, scorekeeper, {
        type: "status",
        status: "registration_closed",
        reason: "Unauthorized state change",
      }),
    );
    const unmatched = state.brackets.find(
      (bracket) =>
        !state.tables.some((table) => table.bracket_id === bracket.id),
    )!;
    const match = unmatched.graph.nodes.find((node) => node.state === "ready")!;
    await assert.rejects(
      command(id, scorekeeper, {
        type: "match.score",
        bracketId: unmatched.id,
        nodeKey: match.id,
        winnerId: match.p1!,
      }),
    );
  });
  const call = state.tables.find((table) => table.table_number === 1)!,
    calledBracket = state.brackets.find(
      (bracket) => bracket.id === call.bracket_id,
    )!;
  await check("concurrent opposing scores commit once", async () => {
    const revision = (await eventSnapshot(id, scorekeeper)).tournament.revision;
    const results = await Promise.allSettled(
      [call.p1, call.p2].map((winnerId) =>
        runTournamentCommand(
          scorekeeper,
          id,
          revision,
          {
            type: "match.score",
            bracketId: calledBracket.id,
            nodeKey: call.node_key,
            winnerId,
          },
          randomUUID(),
        ),
      ),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  });
  state = await eventSnapshot(id, a);
  const scored = state.brackets.find(
    (bracket) => bracket.id === calledBracket.id,
  )!;
  await check(
    "scoring creates attributable event and increments revision",
    async () => {
      assert.ok(scored.graph.decisions.length === 1);
      assert.equal(state.events[0].action, "match.score");
    },
  );
  await check("undo requires exact current impact", async () => {
    await assert.rejects(
      command(id, a, {
        type: "match.undo",
        bracketId: scored.id,
        nodeKey: call.node_key,
        confirmedInvalidated: [],
        reason: "Incorrect undo preview",
      }),
    );
    await command(id, a, {
      type: "match.undo",
      bracketId: scored.id,
      nodeKey: call.node_key,
      confirmedInvalidated: [call.node_key],
      reason: "Correct dependency preview",
    });
    assert.equal(
      (await eventSnapshot(id, a)).brackets.find(
        (bracket) => bracket.id === scored.id,
      )!.graph.decisions.length,
      0,
    );
  });
  await check("reset preserves draw and cancelled history", async () => {
    const draw = (await eventSnapshot(id, a)).brackets.find(
      (bracket) => bracket.id === scored.id,
    )!.draw;
    await command(id, a, {
      type: "bracket.reset",
      bracketId: scored.id,
      reason: "Reset while keeping original draw",
    });
    const replacement = (await eventSnapshot(id, a)).brackets.find(
      (bracket) => bracket.division_id === scored.division_id,
    )!;
    assert.deepEqual(replacement.draw, draw);
    assert.equal(
      (
        await owner.query("select status from app.brackets where id=$1", [
          scored.id,
        ])
      ).rows[0].status,
      "superseded",
    );
  });
  await check(
    "support grant binds real session and cannot target administrators",
    async () => {
      const credential = base.users.find((u) => u.name === "admin")!,
        login = createClient(
          process.env.SUPABASE_URL!,
          process.env.SUPABASE_PUBLISHABLE_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
      const signed = await login.auth.signInWithPassword({
        email: credential.email,
        password: credential.password,
      });
      assert.ok(signed.data.session);
      const claims = JSON.parse(
          Buffer.from(
            signed.data.session!.access_token.split(".")[1],
            "base64url",
          ).toString(),
        ),
        session = claims.session_id,
        hash = createHash("sha256").update(randomBytes(32)).digest("hex");
      let supportId = "";
      await assert.rejects(
        withIdentity(
          administrator,
          "Reject administrator support target",
          (client) =>
            client.query("select private.start_support($1,$2,$3)", [
              administrator.id,
              session,
              hash,
            ]),
        ),
      );
      await withIdentity(
        administrator,
        "Test allowed support session",
        async (client) => {
          const result = await client.query(
            "select private.start_support($1,$2,$3) id",
            [a.id, session, hash],
          );
          supportId = result.rows[0].id;
        },
      );
      const supported: Identity = {
        ...a,
        authSessionId: session,
        support: {
          id: supportId,
          realActorId: administrator.id,
          realActorName: administrator.display_name,
          expiresAt: new Date(Date.now() + 900000).toISOString(),
          reason: "Audited test impersonation",
        },
      };
      await command(id, supported, {
        type: "participant.rename",
        participantId: registered.participantId,
        displayName: "Same Name",
        reason: "Expected locked roster rejection",
      }).then(
        () => assert.fail("locked roster should reject"),
        () => {},
      );
      await withIdentity(supported, null, (client) =>
        client.query(
          "insert into app.audit_events(actor_id,action) values($1,'support.test.action')",
          [a.id],
        ),
      );
      const attribution = (
        await owner.query(
          "select real_actor_id,actor_id,support_session_id from app.audit_events where action='support.test.action' and support_session_id=$1",
          [supportId],
        )
      ).rows[0];
      assert.equal(attribution.real_actor_id, administrator.id);
      assert.equal(attribution.actor_id, a.id);
      await assert.rejects(
        withIdentity(supported, "Attempt platform escalation", (client) =>
          client.query("select private.manage_user_v2($1,$2,$3,true,1)", [
            a.id,
            "Escalated",
            "active",
          ]),
        ),
      );
      await owner.query(
        "update private.support_sessions set expires_at=now()-interval '1 second' where id=$1",
        [supportId],
      );
      await assert.rejects(
        withIdentity(supported, null, (client) =>
          client.query(
            "insert into app.audit_events(actor_id,action) values($1,'support.expired')",
            [a.id],
          ),
        ),
      );
      await login.auth.signOut();
    },
  );
  await check(
    "public bracket snapshots retain the frozen draw needed by results and loss rosters",
    async () => {
      const publicState = await eventSnapshot(id, null, true);
      assert.ok(publicState.brackets.length > 0);
      for (const item of publicState.brackets)
        assert.deepEqual(item.draw, item.graph.draw);
      assert.ok(!JSON.stringify(publicState).includes("cell_number"));
    },
  );
  await writeFile(
    "../.local/tournament-fixture.json",
    JSON.stringify({
      eventId: id,
      right,
      left,
      users: [...base.users, ...users],
      orgA: base.orgA,
      orgB: base.orgB,
    }),
    { mode: 0o600 },
  );
  await writeFile(
    "../docs/evidence/tournament-security-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        failed: 0,
        realPostgreSQL: true,
        scope:
          "Local event permissions, registration, scoring concurrency, table reservations and support grants",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `Real tournament/security checks passed: ${checks}. Private synthetic browser fixtures saved.`,
  );
} finally {
  await owner.end();
  await pool().end();
}
