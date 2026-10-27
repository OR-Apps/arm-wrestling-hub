import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createTournament } from "../../src/server/tournaments";
import { eventSnapshot } from "../../src/server/tournament-store";
import { runTournamentCommand } from "../../src/server/tournament-commands";
import { pool } from "../../src/server/database";
import type { Identity } from "../../src/server/actor-context";
import {
  createTournamentSchema,
  divisionFields,
  registrationSchema,
  type TournamentCommand,
} from "../../src/contracts/tournaments";

// Exercise legacy controls through the current services, using fresh local synthetic events without touching Flask source files.
for (const key of ["DATABASE_URL", "MIGRATION_DATABASE_URL", "SUPABASE_URL"])
  if (!["127.0.0.1", "localhost"].includes(new URL(process.env[key]!).hostname))
    throw Error("Legacy workflow acceptance is local only.");
const base = JSON.parse(await readFile("../.local/e2e-fixture.json", "utf8")),
  u = base.users.find((u: { name: string }) => u.name === "ownerA");
const actor: Identity = {
  id: u.id,
  email: u.email,
  display_name: u.name,
  is_platform_admin: false,
  status: "active",
};
const settings = createTournamentSchema.parse({
  organizationId: base.orgA,
  name: "Legacy controls " + randomUUID().slice(0, 8),
  startsAt: new Date(Date.now() + 120 * 86400000).toISOString(),
  timeZone: "America/Chicago",
  seedDefaults: true,
});
let id = "",
  checks = 0,
  right = "",
  left = "",
  custom = "";
async function state() {
  return eventSnapshot(id, actor);
}
async function command(value: TournamentCommand) {
  return runTournamentCommand(
    actor,
    id,
    (await state()).tournament.revision,
    value,
    randomUUID(),
  );
}
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    checks++;
  } catch (error) {
    console.error("Failed legacy control:", name);
    throw error;
  }
}
try {
  await check(
    "independent events seed thirty starter divisions once",
    async () => {
      id = (await createTournament(actor, settings, randomUUID())).id;
      assert.equal((await state()).divisions.length, 30);
      const second = (
        await createTournament(
          actor,
          {
            ...settings,
            name: "Independent legacy control " + randomUUID().slice(0, 8),
            seedDefaults: false,
          },
          randomUUID(),
        )
      ).id;
      assert.notEqual(id, second);
      assert.equal((await eventSnapshot(second, actor)).divisions.length, 0);
    },
  );
  await check(
    "removed defaults stay removed after renaming and repeated reads",
    async () => {
      const first = (await state()).divisions[0];
      await command({
        type: "division.remove",
        divisionId: first.id,
        bothArms: false,
        reason: "Remove a starter division before registration",
      });
      const editable = {
        name: settings.name + " renamed",
        description: settings.description,
        venue: settings.venue,
        startsAt: settings.startsAt,
        endsAt: settings.endsAt,
        timeZone: settings.timeZone,
        registrationClosesAt: settings.registrationClosesAt,
        visibility: settings.visibility,
        tableCount: settings.tableCount,
        autoAssign: settings.autoAssign,
        waiverText: settings.waiverText,
      };
      await command({
        type: "configure",
        settings: editable,
        reason: "Rename without resurrecting deleted defaults",
      });
      for (let i = 0; i < 2; i++)
        assert.equal((await state()).divisions.length, 29);
    },
  );
  await check(
    "women and custom classes support independent arms and edits",
    async () => {
      await command({
        type: "division.create",
        division: divisionFields.parse({
          name: "Legacy Women",
          category: "Women",
          minAge: 18,
          minWeight: 100,
          maxWeight: 180,
        }),
        arms: ["Right", "Left"],
      });
      let s = await state();
      right = s.divisions.find(
        (d) => d.name === "Legacy Women" && d.arm === "Right",
      )!.id;
      left = s.divisions.find(
        (d) => d.name === "Legacy Women" && d.arm === "Left",
      )!.id;
      await command({
        type: "division.update",
        divisionId: right,
        bothArms: true,
        division: divisionFields.parse({
          name: "Women Open 100–180",
          category: "Women",
          minAge: 18,
          minWeight: 100,
          maxWeight: 180,
        }),
        reason: "Rename both class arms while preserving their rules",
      });
      assert.equal(
        (await state()).divisions.filter((d) => d.name === "Women Open 100–180")
          .length,
        2,
      );
      await command({
        type: "division.create",
        division: divisionFields.parse({
          name: "Custom Open",
          category: "Custom",
        }),
        arms: ["Left"],
      });
      s = await state();
      custom = s.divisions.find((d) => d.name === "Custom Open")!.id;
    },
  );
  await check(
    "assisted multi-arm entries keep stable identities and honor eligibility",
    async () => {
      for (const status of ["published", "registration_open"] as const)
        await command({
          type: "status",
          status,
          reason: "Open synthetic legacy workflow registration",
        });
      for (const displayName of ["Legacy One", "Legacy Two", "Legacy Three"])
        await command({
          type: "registration.assisted",
          registration: registrationSchema.parse({
            displayName,
            divisionIds: [right, left],
            publicDisplay: true,
            category: "Women",
            birthDate: "1995-01-01",
            weight: 140,
            weightUnit: "lb",
            waiverAccepted: true,
            waiverVersion: 1,
          }),
        });
      const s = await state();
      assert.equal(
        s.entries.filter((e) => e.status === "registered").length,
        6,
      );
      assert.equal(s.participants.length, 3);
      for (const p of s.participants)
        assert.equal(
          s.entries.filter((e) => e.participant_id === p.id).length,
          2,
        );
      await assert.rejects(
        command({
          type: "registration.assisted",
          registration: registrationSchema.parse({
            displayName: "Over weight must fail",
            divisionIds: [right, left],
            publicDisplay: true,
            category: "Women",
            birthDate: "1995-01-01",
            weight: 190,
            weightUnit: "lb",
            waiverAccepted: true,
            waiverVersion: 1,
          }),
        }),
      );
      assert.equal((await state()).participants.length, 3);
    },
  );
  await check(
    "roster rename, check-in, weigh-in, move and cancellation preserve identity",
    async () => {
      const initial = await state(),
        p = initial.participants.find((p) => p.display_name === "Legacy One")!,
        r = initial.entries.find(
          (e) => e.participant_id === p.id && e.division_id === right,
        )!,
        l = initial.entries.find(
          (e) => e.participant_id === p.id && e.division_id === left,
        )!;
      await command({
        type: "participant.rename",
        participantId: p.id,
        displayName: "Name preserved, Jr.",
        reason: "Correct synthetic competitor display name",
      });
      await command({
        type: "registration.checkin",
        entryId: r.id,
        checkedIn: true,
        weighedIn: true,
      });
      await command({
        type: "registration.move",
        entryId: l.id,
        divisionId: custom,
        reason: "Move an entry before either bracket starts",
      });
      assert.equal(
        (await state()).entries.find((e) => e.id === l.id)!.participant_id,
        p.id,
      );
      await command({
        type: "registration.cancel",
        entryId: (await state()).entries.find(
          (e) =>
            e.participant_id === p.id &&
            e.division_id === custom &&
            e.status === "registered",
        )!.id,
        reason: "Cancel the moved synthetic entry",
      });
      const s = await state();
      assert.equal(
        s.participants.find((x) => x.id === p.id)!.display_name,
        "Name preserved, Jr.",
      );
      assert.equal(s.entries.find((e) => e.id === r.id)!.checked_in, true);
      assert.equal(s.entries.find((e) => e.id === r.id)!.weighed_in, true);
      assert.equal(
        s.entries.filter((e) => e.status === "registered").length,
        5,
      );
    },
  );
  await check(
    "one-to-twenty tables support manual calls, unassignment, conflict guards and resume",
    async () => {
      await command({
        type: "table.configure",
        tableCount: 1,
        autoAssign: false,
        reason: "Use one manual table before drawing",
      });
      for (const divisionId of [right, left])
        await command({
          type: "bracket.start",
          divisionId,
          reason: "Draw independent arms for table acceptance",
        });
      await command({
        type: "table.configure",
        tableCount: 20,
        autoAssign: false,
        reason: "Exercise the legacy twenty-table maximum",
      });
      const s = await state(),
        r = s.brackets.find((b) => b.division_id === right)!,
        l = s.brackets.find((b) => b.division_id === left)!,
        rn = r.graph.nodes.find((n) => n.state === "ready")!,
        ln = l.graph.nodes.find((n) => n.state === "ready")!;
      await command({
        type: "table.assign",
        bracketId: r.id,
        nodeKey: rn.id,
        tableNumber: 1,
      });
      await assert.rejects(
        command({
          type: "table.assign",
          bracketId: l.id,
          nodeKey: ln.id,
          tableNumber: 1,
        }),
      );
      await assert.rejects(
        command({
          type: "table.assign",
          bracketId: l.id,
          nodeKey: ln.id,
          tableNumber: 2,
        }),
      );
      const call = (await state()).tables.find((c) => c.table_number === 1)!;
      await command({ type: "table.start", assignmentId: call.id });
      await command({ type: "table.unassign", assignmentId: call.id });
      await command({
        type: "table.assign",
        bracketId: l.id,
        nodeKey: ln.id,
        tableNumber: 20,
      });
      await assert.rejects(
        command({
          type: "table.configure",
          tableCount: 1,
          autoAssign: false,
          reason: "Do not orphan an occupied high-numbered table",
        }),
      );
      const high = (await state()).tables.find((c) => c.table_number === 20)!;
      await command({ type: "table.unassign", assignmentId: high.id });
      await command({ type: "table.resume" });
      assert.ok((await state()).tables.some((c) => c.table_number !== null));
    },
  );
  await check(
    "started rosters are guarded and cancel/reset retain original entries and draw",
    async () => {
      const initial = await state(),
        bracket = initial.brackets.find((b) => b.division_id === right)!,
        entry = initial.entries.find(
          (e) => e.division_id === right && e.status === "registered",
        )!;
      await assert.rejects(
        command({
          type: "registration.cancel",
          entryId: entry.id,
          reason: "No silent removal after the draw",
        }),
      );
      await command({
        type: "bracket.cancel",
        bracketId: bracket.id,
        reason: "Cancel the draw while retaining all roster entries",
      });
      assert.equal(
        (await state()).entries.filter((e) => e.status === "registered").length,
        5,
      );
      assert.ok(!(await state()).brackets.some((b) => b.id === bracket.id));
      await command({
        type: "bracket.start",
        divisionId: right,
        reason: "Start a new draw from the retained roster",
      });
      const current = (await state()).brackets.find(
        (b) => b.division_id === right,
      )!;
      await command({
        type: "bracket.reset",
        bracketId: current.id,
        reason: "Reset scores using the same frozen draw",
      });
      assert.deepEqual(
        (await state()).brackets.find((b) => b.division_id === right)!.draw,
        current.draw,
      );
    },
  );
  await writeFile(
    "../docs/evidence/legacy-control-results.json",
    JSON.stringify(
      {
        checks,
        passed: checks,
        remoteServices: false,
        scope:
          "Defaults, independent events, class/rule edits, assisted multi-arm roster operations, manual/automatic table safety and cancel/reset retention",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Legacy workflow control checks passed: ${checks}.`);
} finally {
  await pool().end();
}
