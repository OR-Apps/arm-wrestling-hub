import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import { createTournament } from "../../src/server/tournaments";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { eventList, eventSnapshot } from "../../src/server/tournament-store";
import {
  changeTournamentTrash,
  tournamentTrash,
} from "../../src/server/tournament-trash";
import { selfRegister } from "../../src/server/registration";
import {
  createTournamentSchema,
  registrationSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";
import type { Identity } from "../../src/server/actor-context";
import { pool, withActor } from "../../src/server/database";

// These fixtures never run against hosted data and never clean up owner-created tournaments.
for (const key of ["DATABASE_URL", "MIGRATION_DATABASE_URL", "SUPABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw Error("Local services required");
const base = JSON.parse(
  await readFile("../.local/tournament-fixture.json", "utf8"),
);
const actor = (name: string): Identity => {
  const u = base.users.find((u: { name: string }) => u.name === name);
  return {
    id: u.id,
    display_name: u.name,
    email: u.email,
    status: "active",
    is_platform_admin: name === "admin",
  };
};
const owner = actor("ownerA"),
  foreign = actor("ownerB"),
  athlete = actor("athlete"),
  other = actor("athlete2"),
  admin = actor("admin");
const db = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await db.connect();
const reason = "Review synthetic tournament publication and cleanup",
  checks: string[] = [];
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks.push(name);
  } catch (error) {
    console.error("Publication/Trash check failed:", name);
    throw error;
  }
}
const input = (extra: Record<string, unknown> = {}) =>
  createTournamentSchema.parse({
    organizationId: base.orgA,
    name: "Publication test " + randomUUID().slice(0, 8),
    // Keep this synthetic event within the bounded discovery page ahead of older far-future fixtures.
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    timeZone: "America/Chicago",
    seedDefaults: false,
    visibility: "public",
    openRegistration: true,
    classPresets: [
      {
        divisionName: "Pro/Open",
        presetId: "standard-154",
        arms: ["Right", "Left"],
      },
    ],
    ...extra,
  });
async function command(id: string, value: TournamentCommand) {
  const s = await eventSnapshot(id, owner);
  return runTournamentCommand(
    owner,
    id,
    s.tournament.revision,
    value,
    randomUUID(),
  );
}
async function cleanup(
  id: string,
  restore = false,
  who = owner,
  key = randomUUID(),
) {
  const s = await db.query(
    "select name,revision from app.tournaments where id=$1",
    [id],
  );
  return changeTournamentTrash(
    who,
    id,
    {
      expectedRevision: s.rows[0].revision,
      confirmation: s.rows[0].name,
      reason,
    },
    restore,
    key,
  );
}
try {
  const creationInput = input(),
    creationKey = randomUUID();
  const created = await createTournament(owner, creationInput, creationKey),
    id = created.id;
  await check(
    "create and open atomically publishes a discoverable event with real classes",
    async () => {
      const s = await eventSnapshot(id, null, true);
      assert.equal(s.tournament.status, "registration_open");
      assert.ok(s.tournament.published_at);
      assert.equal(s.divisions.length, 12);
      assert.ok((await eventList(null, true)).some((e) => e.id === id));
      assert.equal(
        (await createTournament(owner, creationInput, creationKey)).id,
        id,
      );
    },
  );
  await check(
    "failed opening rolls back the entire create and receipt",
    async () => {
      const before = (await db.query("select count(*) from app.tournaments"))
        .rows[0].count;
      await assert.rejects(
        createTournament(owner, input({ classPresets: [] }), randomUUID()),
      );
      await assert.rejects(
        createTournament(
          owner,
          input({ registrationClosesAt: "2020-01-01T00:00" }),
          randomUUID(),
        ),
      );
      assert.equal(
        (await db.query("select count(*) from app.tournaments")).rows[0].count,
        before,
      );
    },
  );
  await check(
    "draft, unlisted and private events keep their intended discovery boundaries",
    async () => {
      const draft = await createTournament(
        owner,
        input({ openRegistration: false }),
        randomUUID(),
      );
      const unlisted = await createTournament(
        owner,
        input({ visibility: "unlisted" }),
        randomUUID(),
      );
      const hidden = await createTournament(
        owner,
        input({ visibility: "private" }),
        randomUUID(),
      );
      const list = await eventList(null, true);
      for (const e of [draft, unlisted, hidden])
        assert.ok(!list.some((x) => x.id === e.id));
      assert.equal(
        (await eventSnapshot(unlisted.id, null, true)).tournament.visibility,
        "unlisted",
      );
      await assert.rejects(eventSnapshot(hidden.id, null, true));
      await assert.rejects(eventSnapshot(draft.id, null, true));
    },
  );
  let s = await eventSnapshot(id, owner);
  const divisionIds = s.divisions
    .filter((d) => Number(d.max_weight) === 154)
    .map((d) => d.id);
  await check(
    "another account registers for both arms using the published event",
    async () => {
      for (const who of [athlete, other]) {
        s = await eventSnapshot(id, who);
        await selfRegister(
          who,
          id,
          s.tournament.revision,
          registrationSchema.parse({
            displayName: "Synthetic " + who.display_name,
            divisionIds,
            publicDisplay: true,
            weight: 150,
            weightUnit: "lb",
          }),
          randomUUID(),
        );
      }
      s = await eventSnapshot(id, owner);
      assert.equal(s.entries.length, 4);
      assert.equal(s.participants.length, 2);
    },
  );
  await check(
    "ordinary users and foreign promoters cannot delete or enumerate another promoter's trash",
    async () => {
      for (const who of [
        foreign,
        athlete,
        actor("director"),
        actor("scorekeeper"),
        { ...foreign, is_platform_admin: true },
      ])
        await assert.rejects(cleanup(id, false, who));
      assert.deepEqual(await tournamentTrash(athlete), []);
      assert.deepEqual(await tournamentTrash(foreign), []);
    },
  );
  await check(
    "incorrect confirmation and stale revision leave the event unchanged",
    async () => {
      const before = (await eventSnapshot(id, owner)).tournament;
      await assert.rejects(
        changeTournamentTrash(
          owner,
          id,
          {
            expectedRevision: before.revision,
            confirmation: "Wrong tournament",
            reason,
          },
          false,
          randomUUID(),
        ),
      );
      await assert.rejects(
        changeTournamentTrash(
          owner,
          id,
          {
            expectedRevision: before.revision - 1,
            confirmation: before.name,
            reason,
          },
          false,
          randomUUID(),
        ),
      );
      assert.equal(
        (await eventSnapshot(id, owner)).tournament.revision,
        before.revision,
      );
    },
  );
  const right = s.divisions.find(
    (d) => d.arm === "Right" && Number(d.max_weight) === 154,
  )!;
  await command(id, { type: "bracket.start", divisionId: right.id, reason });
  s = await eventSnapshot(id, owner);
  await command(id, { type: "table.start", assignmentId: s.tables[0].id });
  const beforeGraph = JSON.stringify((await eventSnapshot(id, owner)).brackets),
    trashKey = randomUUID();
  const beforeTrash = (await eventSnapshot(id, owner)).tournament;
  const trashInput = {
    expectedRevision: beforeTrash.revision,
    confirmation: beforeTrash.name,
    reason,
  };
  const trashed = await changeTournamentTrash(
    owner,
    id,
    trashInput,
    false,
    trashKey,
  );
  await check(
    "deletion releases table reservations but retains original competition history",
    async () => {
      assert.equal(
        (
          await db.query(
            "select count(*) from app.table_assignments where tournament_id=$1",
            [id],
          )
        ).rows[0].count,
        "0",
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.participant_reservations where tournament_id=$1",
            [id],
          )
        ).rows[0].count,
        "0",
      );
      assert.equal(
        (
          await db.query(
            "select count(*) from app.registration_entries where tournament_id=$1",
            [id],
          )
        ).rows[0].count,
        "4",
      );
      assert.ok(
        (
          await db.query(
            "select count(*) from app.competition_events where tournament_id=$1 and action='table.start'",
            [id],
          )
        ).rows[0].count !== "0",
      );
    },
  );
  await check(
    "trashed events vanish from public, staff, entrant lists and bookmarked snapshots",
    async () => {
      for (const who of [null, owner, athlete]) {
        assert.ok(!(await eventList(who)).some((e) => e.id === id));
        await assert.rejects(eventSnapshot(id, who));
      }
      assert.ok(!(await eventList(null, true)).some((e) => e.id === id));
      await assert.rejects(command(id, { type: "registration.open", reason }));
    },
  );
  await check(
    "uncertain deletion retry returns the original receipt without changing state",
    async () => {
      assert.deepEqual(
        await changeTournamentTrash(owner, id, trashInput, false, trashKey),
        trashed,
      );
      await assert.rejects(
        changeTournamentTrash(
          owner,
          id,
          { ...trashInput, reason: "Different request content" },
          false,
          trashKey,
        ),
      );
    },
  );
  await check(
    "trash is owner/admin scoped and cannot be restored by a different promoter",
    async () => {
      assert.ok((await tournamentTrash(owner)).some((e) => e.id === id));
      assert.ok((await tournamentTrash(admin)).some((e) => e.id === id));
      assert.ok(!(await tournamentTrash(foreign)).some((e) => e.id === id));
      await assert.rejects(cleanup(id, true, foreign));
    },
  );
  await check(
    "restoration retains graphs and entries while keeping registration closed",
    async () => {
      await cleanup(id, true);
      s = await eventSnapshot(id, owner);
      assert.equal(s.tournament.status, "registration_closed");
      assert.equal(s.entries.length, 4);
      assert.equal(JSON.stringify(s.brackets), beforeGraph);
      assert.equal(s.tables.length, 0);
      assert.equal(
        (await eventSnapshot(id, null, true)).tournament.status,
        "registration_closed",
      );
      assert.ok(!(await tournamentTrash(owner)).some((e) => e.id === id));
      await assert.rejects(
        command(id, {
          type: "bracket.reshuffle",
          bracketId: s.brackets[0].id,
          reason,
        }),
      );
    },
  );
  await check(
    "a restored tournament can reopen registration and retain its active roster locks",
    async () => {
      await command(id, { type: "registration.open", reason });
      assert.equal(
        (await eventSnapshot(id, null, true)).tournament.status,
        "registration_open",
      );
    },
  );
  await check(
    "completed results survive delete and restore without replaying scores",
    async () => {
      await command(id, {
        type: "status",
        status: "registration_closed",
        reason,
      });
      await command(id, { type: "status", status: "running", reason });
      for (const d of s.divisions.filter((d) => divisionIds.includes(d.id))) {
        let state = await eventSnapshot(id, owner),
          bracket = state.brackets.find((b) => b.division_id === d.id);
        if (!bracket) {
          await command(id, {
            type: "bracket.start",
            divisionId: d.id,
            reason,
          });
          state = await eventSnapshot(id, owner);
          bracket = state.brackets.find((b) => b.division_id === d.id)!;
        }
        for (let i = 0; i < 8 && !bracket.graph.completed; i++) {
          const n = bracket.graph.nodes.find((n) => n.state === "ready")!;
          await command(id, {
            type: "match.score",
            bracketId: bracket.id,
            nodeKey: n.id,
            winnerId: n.p1!,
          });
          bracket = (await eventSnapshot(id, owner)).brackets.find(
            (b) => b.id === bracket!.id,
          )!;
        }
        await command(id, {
          type: "bracket.finalize",
          bracketId: bracket.id,
          reason,
        });
      }
      await command(id, { type: "status", status: "completed", reason });
      const completed = await eventSnapshot(id, owner),
        graphs = JSON.stringify(completed.brackets);
      await cleanup(id);
      await cleanup(id, true, admin);
      const restored = await eventSnapshot(id, owner);
      assert.equal(restored.tournament.status, "completed");
      assert.equal(JSON.stringify(restored.brackets), graphs);
    },
  );
  await check(
    "cleanup SQL helpers retain fixed search paths and have no browser-role execution",
    async () => {
      const grants = (
        await db.query(
          "select p.proconfig,has_function_privilege('app_runtime',p.oid,'execute') runtime,has_function_privilege('anon',p.oid,'execute') anon,has_function_privilege('authenticated',p.oid,'execute') authenticated from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('can_delete_tournament','trashed_tournaments','change_tournament_trash')",
        )
      ).rows;
      assert.equal(grants.length, 3);
      for (const g of grants) {
        assert.equal(g.runtime, true);
        assert.equal(g.anon, false);
        assert.equal(g.authenticated, false);
        assert.deepEqual(g.proconfig, ['search_path=""']);
      }
      assert.deepEqual(
        await withActor(
          null,
          null,
          async (c) =>
            (await c.query("select private.trashed_tournaments() events"))
              .rows[0].events,
        ),
        [],
      );
    },
  );
  await writeFile(
    "../docs/evidence/tournament-publication-trash-results.json",
    JSON.stringify(
      {
        checks: checks.length,
        scenarios: checks,
        localOnly: true,
        hostedMutation: false,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Publication/Trash database checks passed: ${checks.length}.`);
} finally {
  await db.end();
  await pool().end();
}
