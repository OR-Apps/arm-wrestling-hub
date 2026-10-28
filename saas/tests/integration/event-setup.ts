import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import { createTournament } from "../../src/server/tournaments";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { eventSnapshot } from "../../src/server/tournament-store";
import {
  createTournamentSchema,
  registrationSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";
import type { Identity } from "../../src/server/actor-context";
import { HttpError } from "../../src/server/http-errors";
import { pool, withActor } from "../../src/server/database";
import { correction } from "../../src/domain/bracket";

// Never run mutation/security fixtures against hosted services; the owner-authorized Render rehearsal uses a separate guarded harness.
for (const key of ["MIGRATION_DATABASE_URL", "DATABASE_URL", "SUPABASE_URL"])
  if (!["localhost", "127.0.0.1"].includes(new URL(process.env[key]!).hostname))
    throw Error("Event setup integration requires loopback services");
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
const a = actor("ownerA"),
  b = actor("ownerB"),
  athlete = actor("athlete2");
const db = new pg.Client({
  connectionString: process.env.MIGRATION_DATABASE_URL,
});
await db.connect();
const suffix = randomUUID().slice(0, 8),
  reason = "Review isolated event setup acceptance",
  checks: string[] = [];
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks.push(name);
  } catch (error) {
    console.error("Failed event setup check:", name);
    throw error;
  }
}
async function make(extra: Record<string, unknown> = {}) {
  return createTournament(
    a,
    createTournamentSchema.parse({
      organizationId: base.orgA,
      name: "Event setup " + suffix + " " + randomUUID().slice(0, 5),
      startsAt: "2026-11-28T12:00",
      timeZone: "America/Chicago",
      visibility: "public",
      seedDefaults: false,
      ...extra,
    }),
    randomUUID(),
  );
}
async function command(id: string, value: TournamentCommand, who = a) {
  const before = await eventSnapshot(id, who);
  return runTournamentCommand(
    who,
    id,
    before.tournament.revision,
    value,
    randomUUID(),
  );
}
const denied = (error: unknown) =>
  error instanceof HttpError && [400, 404, 409, 412].includes(error.status);
const settings = {
  description: "",
  venue: "",
  startsAt: "2026-11-28T12:00",
  endsAt: "",
  timeZone: "America/Chicago",
  registrationClosesAt: "",
  visibility: "public" as const,
  tableCount: 4,
  autoAssign: true,
  waiverText: "",
};
try {
  const event = await make({
    seedDefaults: true,
    rulesText: "READY GO; promoter-defined rules",
    schedule: [
      {
        title: "Early weigh-in",
        startsAt: "2026-11-27T18:00",
        endsAt: "2026-11-27T20:00",
      },
    ],
    classPresets: [
      {
        divisionName: "Amateur",
        presetId: "standard-154",
        arms: ["Right", "Left"],
      },
    ],
  });
  await check(
    "explicit presets override legacy defaults once and store real eligible bounds",
    async () => {
      const state = await eventSnapshot(event.id, a);
      assert.equal(state.divisions.length, 12);
      assert.ok(state.divisions.every((d) => d.division_name === "Amateur"));
      const upper = state.divisions.find((d) => Number(d.max_weight) === 176)!;
      assert.equal(Number(upper.min_weight), 154);
      assert.equal(upper.name, "Amateur — 176 lb");
    },
  );
  await command(event.id, { type: "status", status: "published", reason });
  await check(
    "public rules/schedule enrichment and group labels exclude private roster fields",
    async () => {
      const state = await eventSnapshot(event.id, null, true);
      assert.equal(
        state.tournament.rules_text,
        "READY GO; promoter-defined rules",
      );
      assert.equal(
        state.tournament.agenda?.[0].starts_at,
        "2026-11-28T00:00:00.000Z",
      );
      assert.equal(state.divisions[0].division_name, "Amateur");
      assert.equal(state.competitionStarted, false);
      assert.deepEqual(state.publicRoster, []);
    },
  );
  await check(
    "legacy settings omissions preserve rules/schedule; explicit empty values clear them",
    async () => {
      const state = await eventSnapshot(event.id, a);
      await command(event.id, {
        type: "configure",
        settings: { ...settings, name: state.tournament.name },
        reason,
      });
      let current = await eventSnapshot(event.id, a);
      assert.equal(current.tournament.rules_text, state.tournament.rules_text);
      assert.deepEqual(current.tournament.agenda, state.tournament.agenda);
      await command(event.id, {
        type: "configure",
        settings: {
          ...settings,
          name: state.tournament.name,
          rulesText: "",
          schedule: [],
        },
        reason,
      });
      current = await eventSnapshot(event.id, a);
      assert.equal(current.tournament.rules_text, "");
      assert.deepEqual(current.tournament.agenda, []);
    },
  );
  await check(
    "reapplying identical presets preserves edits and creates no duplicate classes",
    async () => {
      const before = await eventSnapshot(event.id, a);
      await command(event.id, {
        type: "division.presets",
        selections: [
          {
            divisionName: "Amateur",
            presetId: "standard-154",
            arms: ["Right", "Left"],
          },
        ],
        reason,
      });
      const after = await eventSnapshot(event.id, a);
      assert.equal(after.divisions.length, 12);
      assert.deepEqual(
        after.divisions.map((d) => d.id).sort(),
        before.divisions.map((d) => d.id).sort(),
      );
    },
  );
  await check(
    "conflicting preset rules roll back the whole batch and receipt",
    async () => {
      const conflicting = await make();
      await command(conflicting.id, {
        type: "division.create",
        division: {
          name: "Amateur — 154 lb",
          divisionName: "Amateur",
          category: "Open",
          skill: "Amateur",
          weightUnit: "lb",
          maxWeight: 153,
        },
        arms: ["Right", "Left"],
      });
      const before = await eventSnapshot(conflicting.id, a);
      await assert.rejects(
        command(conflicting.id, {
          type: "division.presets",
          selections: [
            {
              divisionName: "Masters",
              presetId: "masters-two",
              arms: ["Right"],
            },
            {
              divisionName: "Amateur",
              presetId: "standard-154",
              arms: ["Right"],
            },
          ],
          reason,
        }),
        denied,
      );
      const after = await eventSnapshot(conflicting.id, a);
      assert.equal(after.tournament.revision, before.tournament.revision);
      assert.equal(after.divisions.length, 2);
      assert.ok(after.divisions.every((d) => d.division_name === "Amateur"));
    },
  );
  await check(
    "cross-promoter preset/metadata access and forged administrator flags cannot grant authority",
    async () => {
      await assert.rejects(
        command(
          event.id,
          {
            type: "division.presets",
            selections: [
              {
                divisionName: "Masters",
                presetId: "masters-two",
                arms: ["Right"],
              },
            ],
            reason,
          },
          b,
        ),
        denied,
      );
      const secret = await make({
        visibility: "private",
        rulesText: "Private rules",
      });
      await assert.rejects(
        eventSnapshot(secret.id, { ...b, is_platform_admin: true }),
        denied,
      );
      const missing = await withActor(
        b.id,
        null,
        async (client) =>
          (
            await client.query(
              "select private.event_setup_projection($1) setup",
              [secret.id],
            )
          ).rows[0].setup,
      );
      assert.equal(missing, null);
    },
  );
  await check(
    "old direct/import insert paths derive competitive groups without replacing category/skill",
    async () => {
      const row = (
        await db.query(
          "insert into app.divisions(organization_id,tournament_id,name,arm,category,skill) values($1,$2,$3,'Right','Women','Amateur') returning id,division_name,category,skill",
          [base.orgA, event.id, "Legacy compatible " + suffix],
        )
      ).rows[0];
      assert.equal(row.division_name, "Woman");
      assert.equal(row.category, "Women");
      assert.equal(row.skill, "Amateur");
    },
  );
  const state = await eventSnapshot(event.id, a),
    right = state.divisions.find(
      (d) => d.arm === "Right" && Number(d.max_weight) === 176,
    )!,
    left = state.divisions.find(
      (d) => d.arm === "Left" && Number(d.max_weight) === 176,
    )!;
  await command(event.id, {
    type: "division.update",
    divisionId: right.id,
    division: {
      name: right.name,
      divisionName: "Amateur",
      category: "Open",
      skill: "Amateur",
      minWeight: 154,
      maxWeight: 176,
      weightUnit: "lb",
      capacity: 2,
    },
    bothArms: true,
    reason,
  });
  await command(event.id, { type: "registration.open", reason });
  for (const [index, weight] of [160, 170, 165.5].entries())
    await command(event.id, {
      type: "registration.assisted",
      registration: registrationSchema.parse({
        displayName: `Setup entrant ${index + 1}`,
        divisionIds: [right.id, left.id],
        publicDisplay: true,
        weight,
      }),
    });
  // Emulate an imported non-consenting competitor in a different class; public directory exclusion must hold even for historical rows.
  const hidden = (
    await db.query(
      "insert into app.event_participants(organization_id,tournament_id,display_name,public_display,created_by) values($1,$2,'Private legacy fixture',false,$3) returning id",
      [base.orgA, event.id, a.id],
    )
  ).rows[0].id;
  const hiddenClass = state.divisions.find(
    (d) => d.arm === "Right" && Number(d.max_weight) === 154,
  )!;
  await db.query(
    "insert into app.registration_entries(organization_id,tournament_id,participant_id,division_id) values($1,$2,$3,$4)",
    [base.orgA, event.id, hidden, hiddenClass.id],
  );
  await check(
    "public flat roster publishes only confirmed consented entries and keeps waitlists private",
    async () => {
      const current = await eventSnapshot(event.id, a),
        published = await eventSnapshot(event.id, null, true);
      assert.equal(current.entries.length, 7);
      assert.equal(
        current.entries.filter((e) => e.status === "waitlisted").length,
        2,
      );
      assert.equal(published.publicRoster?.length, 4);
      assert.equal(
        published.publicRoster?.some((r) => r.participant_id === hidden),
        false,
      );
      for (const row of published.publicRoster!)
        assert.deepEqual(Object.keys(row).sort(), [
          "division_id",
          "participant_id",
          "status",
        ]);
      assert.equal(published.entries.length, 0);
      assert.equal(
        published.publicRoster?.some((r) => r.status !== "registered"),
        false,
      );
    },
  );
  await command(event.id, {
    type: "bracket.start",
    divisionId: right.id,
    reason,
  });
  await command(event.id, {
    type: "bracket.start",
    divisionId: left.id,
    reason,
  });
  await check(
    "pre-start reshuffle retains original version, changes the actual draw and remains idempotent",
    async () => {
      const before = await eventSnapshot(event.id, a),
        old = before.brackets.find((b) => b.division_id === right.id)!,
        key = randomUUID(),
        op = { type: "bracket.reshuffle" as const, bracketId: old.id, reason };
      const receipt = await runTournamentCommand(
          a,
          event.id,
          before.tournament.revision,
          op,
          key,
        ),
        after = await eventSnapshot(event.id, a),
        replacement = after.brackets.find((b) => b.division_id === right.id)!;
      assert.notEqual(replacement.id, old.id);
      assert.equal(replacement.version, 2);
      assert.notDeepEqual(replacement.draw, old.draw);
      assert.deepEqual(
        replacement.draw.filter(Boolean).sort(),
        old.draw.filter(Boolean).sort(),
      );
      assert.equal(after.tournament.revision, before.tournament.revision + 1);
      const archived = (
        await db.query("select draw,status from app.brackets where id=$1", [
          old.id,
        ])
      ).rows[0];
      assert.deepEqual(archived.draw, old.draw);
      assert.equal(archived.status, "superseded");
      assert.deepEqual(
        await runTournamentCommand(
          a,
          event.id,
          before.tournament.revision,
          op,
          key,
        ),
        receipt,
      );
      assert.equal(
        (await eventSnapshot(event.id, a)).tournament.revision,
        after.tournament.revision,
      );
      const people = after.tables
        .filter((c) => c.table_number !== null)
        .flatMap((c) => [c.p1, c.p2]);
      assert.equal(new Set(people).size, people.length);
    },
  );
  await check(
    "cross-promoter reshuffle fails and generated rosters stay locked",
    async () => {
      const current = await eventSnapshot(event.id, a),
        bracket = current.brackets.find((b) => b.division_id === right.id)!;
      await assert.rejects(
        command(
          event.id,
          { type: "bracket.reshuffle", bracketId: bracket.id, reason },
          b,
        ),
        denied,
      );
      await assert.rejects(
        command(event.id, {
          type: "division.update",
          divisionId: right.id,
          division: {
            name: right.name,
            divisionName: "Other",
            category: "Open",
            skill: "Amateur",
            weightUnit: "lb",
          },
          bothArms: false,
          reason,
        }),
        denied,
      );
    },
  );
  await check(
    "the first table start permanently closes reshuffling across both arms",
    async () => {
      let current = await eventSnapshot(event.id, a);
      const call = current.tables.find((c) => c.table_number !== null)!;
      await command(event.id, { type: "table.start", assignmentId: call.id });
      await command(event.id, {
        type: "table.unassign",
        assignmentId: call.id,
      });
      current = await eventSnapshot(event.id, a);
      assert.equal(current.competitionStarted, true);
      for (const bracket of current.brackets)
        await assert.rejects(
          command(event.id, {
            type: "bracket.reshuffle",
            bracketId: bracket.id,
            reason,
          }),
          denied,
        );
      await assert.rejects(
        command(event.id, {
          type: "division.presets",
          selections: [
            {
              divisionName: "Masters",
              presetId: "masters-two",
              arms: ["Right"],
            },
          ],
          reason,
        }),
        denied,
      );
    },
  );
  await check(
    "a score followed by undo cannot restore reshuffle permission",
    async () => {
      const other = await make();
      await command(other.id, {
        type: "division.create",
        division: {
          name: "Undo fixture",
          category: "Open",
          skill: "Open",
          weightUnit: "lb",
        },
        arms: ["Right"],
      });
      let s = await eventSnapshot(other.id, a);
      const division = s.divisions[0];
      await command(other.id, { type: "registration.open", reason });
      for (const name of ["Undo A", "Undo B"])
        await command(other.id, {
          type: "registration.assisted",
          registration: registrationSchema.parse({
            displayName: name,
            publicDisplay: true,
            divisionIds: [division.id],
          }),
        });
      await command(other.id, {
        type: "bracket.start",
        divisionId: division.id,
        reason,
      });
      s = await eventSnapshot(other.id, a);
      const bracket = s.brackets[0],
        node = bracket.graph.nodes.find((n) => n.state === "ready")!;
      await command(other.id, {
        type: "match.score",
        bracketId: bracket.id,
        nodeKey: node.id,
        winnerId: node.p1!,
      });
      const scored = await eventSnapshot(other.id, a),
        preview = correction(scored.brackets[0].graph, node.id);
      await command(other.id, {
        type: "match.undo",
        bracketId: bracket.id,
        nodeKey: node.id,
        confirmedInvalidated: preview.invalidated,
        reason,
      });
      s = await eventSnapshot(other.id, a);
      assert.equal(s.brackets[0].graph.decisions.length, 0);
      assert.equal(s.competitionStarted, true);
      await assert.rejects(
        command(other.id, {
          type: "bracket.reshuffle",
          bracketId: bracket.id,
          reason,
        }),
        denied,
      );
    },
  );
  await check(
    "private own-registration setup exposes no other classes, people or public roster",
    async () => {
      const secret = await make({
        visibility: "private",
        rulesText: "Own entrant rules",
        classPresets: [
          {
            divisionName: "Masters",
            presetId: "masters-two",
            arms: ["Right", "Left"],
          },
        ],
      });
      let s = await eventSnapshot(secret.id, a);
      await command(secret.id, {
        type: "division.create",
        division: {
          name: "Owned open",
          divisionName: "Custom",
          category: "Open",
          skill: "Open",
          weightUnit: "lb",
        },
        arms: ["Right"],
      });
      s = await eventSnapshot(secret.id, a);
      const own = s.divisions.find((d) => d.name === "Owned open")!;
      const profile = (
        await db.query("select id from app.puller_profiles where user_id=$1", [
          athlete.id,
        ])
      ).rows[0].id;
      await command(secret.id, { type: "registration.open", reason });
      await command(secret.id, {
        type: "registration.account",
        accountProfileId: profile,
        registration: registrationSchema.parse({
          displayName: "Owned fixture",
          divisionIds: [own.id],
          publicDisplay: true,
        }),
      });
      const viewed = await eventSnapshot(secret.id, athlete);
      assert.equal(viewed.ownedRegistrationOnly, true);
      assert.equal(viewed.divisions.length, 1);
      assert.equal(viewed.divisions[0].division_name, "Custom");
      assert.equal(viewed.tournament.rules_text, "Own entrant rules");
      assert.deepEqual(viewed.publicRoster, []);
      assert.equal(viewed.participants.length, 1);
      await assert.rejects(eventSnapshot(secret.id, null, true), denied);
    },
  );
  await check(
    "new private projection/start helpers have no browser execution grants and retain fixed search paths",
    async () => {
      const grants = await db.query(
        "select routine_name from information_schema.routine_privileges where routine_schema='private' and routine_name in ('event_setup_projection','competition_has_started','initialize_division_group') and grantee in ('PUBLIC','anon','authenticated')",
      );
      assert.equal(grants.rowCount, 0);
      const functions = (
        await db.query(
          "select proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname in ('event_setup_projection','competition_has_started','initialize_division_group')",
        )
      ).rows;
      assert.equal(functions.length, 3);
      assert.ok(
        functions.every((f) =>
          f.proconfig.some((s: string) => s.startsWith("search_path=")),
        ),
      );
    },
  );
  await writeFile(
    "../docs/evidence/event-setup-security-results.json",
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
  console.log(
    `Event setup/division/reshuffle PostgreSQL checks passed: ${checks.length}.`,
  );
} finally {
  await db.end();
  await pool().end();
}
