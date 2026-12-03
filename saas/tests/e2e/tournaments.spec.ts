import { finishEmptyDraft, selectBracketClass } from "./tournament-ui";
import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import pg from "pg";
import jsQR from "jsqr";
import type { EventSnapshot } from "../../src/contracts/tournament-view";

type User = { id: string; name: string; email: string; password: string };
type Fixture = {
  eventId: string;
  right: string;
  left: string;
  orgA: string;
  orgB: string;
  users: User[];
};
const origin = "http://127.0.0.1:3000";
async function fixture(): Promise<Fixture> {
  return JSON.parse(
    await readFile("../.local/tournament-fixture.json", "utf8"),
  );
}
async function signIn(page: Page, user: User, goto = true) {
  if (goto) await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  if (goto) await expect(page).toHaveURL(/\/dashboard$/);
}
async function snapshot(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/v1/tournaments/${id}`);
  expect(response.ok()).toBe(true);
  return response.json() as Promise<EventSnapshot>;
}
async function command(
  request: APIRequestContext,
  id: string,
  operation: unknown,
) {
  const state = await snapshot(request, id);
  const response = await request.post(`/api/v1/tournaments/${id}/commands`, {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: { expectedRevision: state.tournament.revision, command: operation },
  });
  expect(response.ok()).toBe(true);
  return response.json();
}
async function decode(page: Page, bytes: Buffer, type: string) {
  const pixels = await page.evaluate(
    async ({ encoded, type }) => {
      const image = new window.Image();
      image.src = `data:${type};base64,${encoded}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, 512, 512);
      context.drawImage(image, 0, 0, 512, 512);
      return Array.from(context.getImageData(0, 0, 512, 512).data);
    },
    { encoded: bytes.toString("base64"), type },
  );
  return jsQR(new Uint8ClampedArray(pixels), 512, 512)?.data;
}
async function localDatabase() {
  const settings = parseEnv(await readFile(".env.local", "utf8"));
  const url = settings.MIGRATION_DATABASE_URL;
  if (!url) throw new Error("Missing local operator database.");
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("Browser audit checks require local DB.");
  const database = new pg.Client({ connectionString: url });
  await database.connect();
  return database;
}

// Exercise actual UI commands, first-party downloads and anonymous-to-authenticated registration return paths.
test("create, share, register and operate an event across both arms", async ({
  page,
  browser,
}) => {
  // Includes multiple live poll intervals and two independently visible browser windows.
  test.setTimeout(90000);
  test.setTimeout(150000);
  const data = await fixture(),
    admin = data.users.find((u) => u.name === "admin")!,
    entrant = data.users.find((u) => u.name === "athlete2")!;
  await signIn(page, admin);
  await page.goto("/tournaments/new");
  const title = `Browser tournament ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("Promoter", { exact: true }).selectOption(data.orgB);
  await page.getByLabel("Tournament name", { exact: true }).fill(title);

  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Create across promoters for browser acceptance");
  await finishEmptyDraft(page);
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/\/tournaments\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const boardApi = `/api/v1/public/tournaments/${id}/ready-matches`;
  expect((await page.request.get(boardApi)).status()).toBe(404);
  await page.getByRole("button", { name: "Classes", exact: true }).click();
  await page.getByLabel("Class name", { exact: true }).fill("Browser Open");
  await page.getByRole("button", { name: "Add class", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Tournament updated." }).first(),
  ).toBeVisible();
  let state = await snapshot(page.request, id);
  expect(state.divisions).toHaveLength(2);
  const right = state.divisions.find((d) => d.arm === "Right")!.id;
  for (const status of ["published", "registration_open"]) {
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page
      .getByRole("group", { name: "Choose tournament status" })
      .getByRole("button", {
        name: status === "published" ? "Published" : "Registration open",
        exact: true,
      })
      .click();
    await page
      .getByLabel("Reason for this action", { exact: true })
      .fill(`Set ${status} for browser acceptance`);
    await page
      .getByRole("button", { name: "Change tournament status", exact: true })
      .click();
    await expect
      .poll(async () => (await snapshot(page.request, id)).tournament.status)
      .toBe(status);
  }
  await page.getByRole("button", { name: "Registration", exact: true }).click();
  await page
    .getByRole("button", { name: "Walk-in / guest", exact: true })
    .click();
  for (const name of ["Browser One", "Browser Two"]) {
    await page
      .getByLabel("Competitor identity", { exact: true })
      .selectOption("");
    await page
      .getByLabel("Competitor display name", { exact: true })
      .fill(name);
    for (const summary of await page
      .locator(".registration-division:not([open]) summary")
      .all())
      await summary.click();
    for (const checkbox of await page.locator(".division-picker input").all())
      await checkbox.check();
    await page
      .getByLabel(/I have permission to display this competitor/)
      .check();
    await page
      .getByRole("button", { name: "Register competitor", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: `Saved for ${name}` }),
    ).toBeVisible();
  }
  state = await snapshot(page.request, id);
  expect(state.entries.filter((e) => e.status === "registered")).toHaveLength(
    4,
  );
  expect(state.participants).toHaveLength(2);
  await page.getByRole("button", { name: "Share & QR", exact: true }).click();
  const url = `${origin}/t/${id}/register`;
  const registrationLink = page.getByLabel("Registration link", {
    exact: true,
  });
  await expect(registrationLink).toHaveValue(url);
  const qr = page.getByRole("img", {
    name: "Tournament registration QR code",
    exact: true,
  });
  const originalImage = await qr.getAttribute("src");
  expect(originalImage).toBeTruthy();
  // Reopening the tab and refreshing its direct URL must recover the same printable code.
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page.route(
    `**/tournaments/${id}/registration-share`,
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: "Sharing temporarily unavailable" },
      }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Share & QR", exact: true }).click();
  await expect(page.getByText("Sharing temporarily unavailable")).toBeVisible();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(registrationLink).toHaveValue(url);
  await page.reload();
  await expect(registrationLink).toHaveValue(url);
  await expect(qr).toHaveAttribute("src", originalImage!);
  for (const [button, mime] of [
    ["Download PNG", "image/png"],
    ["Download SVG", "image/svg+xml"],
  ]) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: button, exact: true }).click();
    const download = await pending;
    expect(
      await decode(page, await readFile((await download.path())!), mime),
    ).toBe(url);
  }
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-flyer")).toBeVisible();
  await expect(page.locator(".print-flyer")).toContainText(title);
  await expect(page.locator(".print-flyer")).toContainText(url);
  await page.screenshot({
    path: "../.local/tournament-flyer.png",
    fullPage: true,
  });
  await page.emulateMedia({ media: "screen" });
  const entrantContext = await browser.newContext(),
    entrantPage = await entrantContext.newPage();
  try {
    await entrantPage.goto(url);
    await entrantPage
      .getByRole("link", { name: "Sign in to register", exact: true })
      .click();
    await signIn(entrantPage, entrant, false);
    await expect(entrantPage).toHaveURL(url);
    const privateReset = await entrantPage.request.post("/api/v1/profile", {
      headers: { Origin: origin },
      data: { displayName: entrant.name, birthDate: "" },
    });
    expect(privateReset.ok()).toBe(true);
    await entrantPage.reload();
    await entrantPage
      .getByLabel("Competitor display name", { exact: true })
      .fill("Browser self entry");
    // A self-entered date fills an empty reusable profile within the same registration transaction.
    await entrantPage
      .getByLabel("Birth date (private, when age rules apply)", { exact: true })
      .fill("02292000");
    await entrantPage.locator(".registration-division summary").click();
    await entrantPage
      .locator(".division-picker label")
      .filter({ hasText: "Right arm" })
      .getByRole("checkbox")
      .check();
    await entrantPage
      .getByLabel(/I have permission to display this competitor/)
      .check();
    await entrantPage
      .getByRole("button", {
        name: "Register for selected classes",
        exact: true,
      })
      .click();
    await expect(
      entrantPage
        .getByRole("status")
        .filter({ hasText: "Saved for Browser self entry" }),
    ).toBeVisible();
    expect(
      (await (await entrantPage.request.get("/api/v1/profile")).json())
        .birthDate,
    ).toBe("2000-02-29");
    await expect(
      entrantPage.getByRole("heading", { name: "Your entries", exact: true }),
    ).toBeVisible();
  } finally {
    await entrantContext.close();
  }
  await page.bringToFront();
  await expect(page.locator(".connection-badge")).toContainText(
    `revision ${(await snapshot(page.request, id)).tournament.revision}`,
  );
  // Leave matches in the waiting list so the second window can observe the scored bout advance.
  await command(page.request, id, {
    type: "table.configure",
    tableCount: 1,
    autoAssign: false,
    reason: "Exercise live waiting-match display",
  });
  await page
    .getByRole("button", { name: "Announcer & tables", exact: true })
    .click();
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open display in new window" }).click();
  const launched = await popup;
  await expect(launched).toHaveURL(`${origin}/t/${id}/ready-matches`);
  const display = await browser.newPage();
  await display.goto(launched.url());
  await launched.close();
  const boardResponse = await display.request.get(boardApi);
  expect(boardResponse.status()).toBe(200);
  expect(
    (
      await display.request.get(boardApi, {
        headers: { "If-None-Match": boardResponse.headers().etag },
      })
    ).status(),
  ).toBe(304);
  await expect(
    display.getByRole("heading", { name: "Upcoming & ready matches" }),
  ).toBeVisible();
  await expect(
    display.getByText("No matches are waiting for a table."),
  ).toBeVisible();
  await expect(display.getByRole("navigation")).toHaveCount(0);
  await expect(display.getByRole("button")).toHaveCount(0);
  await page.bringToFront();
  await expect(page.locator(".connection-badge")).toContainText(
    `revision ${(await snapshot(page.request, id)).tournament.revision}`,
  );
  await page
    .getByRole("button", { name: "Bracket management", exact: true })
    .click();
  await selectBracketClass(
    page,
    state.divisions.find((d) => d.id === right)!,
  );
  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Freeze browser test draw");
  await page
    .getByRole("button", {
      name: "Start double-elimination bracket",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("WINNERS BRACKET", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("LOSERS BRACKET", { exact: true })).toBeVisible();
  state = await snapshot(page.request, id);
  const bracketId = state.brackets.find((b) => b.division_id === right)!.id;
  const first = state.brackets
    .find((b) => b.id === bracketId)!
    .graph.nodes.find((n) => n.state === "ready")!;
  await display.bringToFront();
  const firstMatch = display
    .getByRole("listitem")
    .filter({ hasText: first.id });
  await expect(firstMatch).toBeVisible({ timeout: 10000 });
  await display.setViewportSize({ width: 320, height: 740 });
  expect(
    await display.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await display.context().setOffline(true);
  await expect(display.getByRole("status")).toHaveText(/Connection lost/, {
    timeout: 10000,
  });
  await expect(firstMatch).toBeVisible();
  await display.context().setOffline(false);
  await expect(display.getByRole("status")).toBeEmpty({ timeout: 10000 });
  await page.bringToFront();
  await page
    .getByRole("button", {
      name: `Record ${state.participants.find((p) => p.id === first.p1)!.display_name} as winner of ${first.id}`,
      exact: true,
    })
    .click();
  await expect
    .poll(
      async () =>
        (await snapshot(page.request, id)).brackets.find(
          (b) => b.id === bracketId,
        )!.graph.decisions.length,
    )
    .toBe(1);
  await display.bringToFront();
  await expect(firstMatch).toHaveCount(0, { timeout: 10000 });
  await expect(display.getByRole("listitem").first()).toBeVisible();
  const advanced = (await snapshot(page.request, id)).brackets
    .find((b) => b.id === bracketId)!
    .graph.nodes.find((n) => n.state === "ready")!;
  const advancedRow = display
    .getByRole("listitem")
    .filter({ hasText: advanced.id });
  await expect(advancedRow).toBeVisible();
  await command(page.request, id, {
    type: "table.assign",
    bracketId,
    nodeKey: advanced.id,
    tableNumber: 1,
  });
  await expect(advancedRow).toHaveCount(0, { timeout: 10000 });
  const assignment = (await snapshot(page.request, id)).tables.find(
    (t) => t.node_key === advanced.id,
  )!;
  await command(page.request, id, {
    type: "table.unassign",
    assignmentId: assignment.id,
  });
  const held = await (await display.request.get(boardApi)).json();
  expect(
    held.matches.some(
      (m: { key: string }) => m.key === `${bracketId}:${advanced.id}`,
    ),
  ).toBe(false);
  await display.close();
  await page.bringToFront();
  let sawReset = false;
  for (let iteration = 0; iteration < 10; iteration++) {
    state = await snapshot(page.request, id);
    const bracket = state.brackets.find((b) => b.id === bracketId)!;
    if (bracket.graph.completed) break;
    const next = bracket.graph.nodes.find((n) => n.state === "ready")!;
    expect(next).toBeTruthy();
    await command(page.request, id, {
      type: "match.score",
      bracketId,
      nodeKey: next.id,
      winnerId: next.stage === "GF1" ? next.p2 : next.p1,
    });
    if (next.stage === "GF1") {
      sawReset = true;
      const after = (await snapshot(page.request, id)).brackets.find(
        (b) => b.id === bracketId,
      )!;
      expect(after.graph.completed).toBe(false);
      expect(after.graph.nodes.find((n) => n.stage === "GF2")!.state).toBe(
        "ready",
      );
    }
  }
  expect(sawReset).toBe(true);
  state = await snapshot(page.request, id);
  expect(
    state.brackets.find((b) => b.id === bracketId)!.graph.standings,
  ).toHaveLength(3);
  await page.reload();
  await page
    .getByRole("button", { name: "Bracket management", exact: true })
    .click();
  await selectBracketClass(
    page,
    state.divisions.find((d) => d.id === right)!,
  );
  await expect(
    page.getByRole("heading", { name: "Placements", exact: true }),
  ).toBeVisible();
  await page
    .getByText("Reset, cancel or finalize this bracket", { exact: true })
    .click();
  const finalize = page.locator("form").filter({
    has: page.getByRole("button", { name: "Finalize results", exact: true }),
  });
  await finalize
    .getByLabel("Reason for this action", { exact: true })
    .fill("Publish reviewed browser test placements");
  await finalize
    .getByRole("button", { name: "Finalize results", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await snapshot(page.request, id)).brackets.find(
          (b) => b.id === bracketId,
        )!.finalized,
    )
    .toBe(true);
  // Finish the other arm and the tournament lifecycle, then verify actual public results and profile navigation.
  state = await snapshot(page.request, id);
  const left = state.divisions.find((d) => d.arm === "Left")!.id;
  await command(page.request, id, {
    type: "bracket.start",
    divisionId: left,
    reason: "Complete both arms in full tournament acceptance",
  });
  let leftBracket = (await snapshot(page.request, id)).brackets.find(
    (b) => b.division_id === left,
  )!;
  for (let round = 0; round < 12 && !leftBracket.graph.completed; round++) {
    const node = leftBracket.graph.nodes.find((n) => n.state === "ready")!;
    await command(page.request, id, {
      type: "match.score",
      bracketId: leftBracket.id,
      nodeKey: node.id,
      winnerId: node.p1,
    });
    leftBracket = (await snapshot(page.request, id)).brackets.find(
      (b) => b.division_id === left,
    )!;
  }
  expect(leftBracket.graph.completed).toBe(true);
  await command(page.request, id, {
    type: "bracket.finalize",
    bracketId: leftBracket.id,
    reason: "Finalize other arm after reviewed placements",
  });
  for (const status of ["registration_closed", "running", "completed"])
    await command(page.request, id, {
      type: "status",
      status,
      reason: "Complete synthetic full tournament lifecycle",
    });
  const guest = await browser.newContext(),
    results = await guest.newPage();
  try {
    await results.goto(`/t/${id}/results`);
    await expect(
      results.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      results.getByText("Browser One", { exact: true }).first(),
    ).toBeVisible();
    await results
      .getByRole("link", { name: "Browser One", exact: true })
      .first()
      .click();
    await expect(
      results.getByText("Tournament participant", { exact: true }),
    ).toBeVisible();
    await expect(results.locator(".event-puller-summary")).toContainText(title);
    await results.goto(`/t/${id}/results`);
    // The entrant registered for Right only; public division order is not a promise of the initially selected arm.
    await selectBracketClass(
      results,
      state.divisions.find((d) => d.id === right)!,
    );
    await results
      .getByRole("link", { name: "Browser self entry", exact: true })
      .first()
      .click();
    await expect(
      results.getByRole("heading", { name: "Profile browser B", exact: true }),
    ).toBeVisible();
    await expect(
      results.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  } finally {
    await guest.close();
  }
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({
    path: "../.local/tournament-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

// Site navigation is shared across sessions; manager mode only focuses the current operator's browser.
test("administrator workspace visibility and personal manager mode", async ({
  page,
  browser,
}) => {
  const data = await fixture();
  await signIn(
    page,
    data.users.find((user) => user.name === "admin")!,
  );
  const manager = page.getByRole("switch", { name: "Tournament manager mode" });
  await manager.click();
  await expect(page).toHaveURL(/scope=manage/);
  await expect(manager).toBeChecked();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeHidden();
  await page.reload();
  await expect(manager).toBeChecked();
  await manager.click();
  await expect(manager).not.toBeChecked();
  await page.goto("/admin");
  const visitor = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  try {
    for (const label of ["Pullers", "Promoters", "Challenges"]) {
      const toggle = page.getByRole("switch", { name: label, exact: true });
      const originallyShown = await toggle.isChecked();
      try {
        await toggle.click();
        await expect(toggle).toBeChecked({ checked: !originallyShown });
        await expect(
          page
            .getByRole("navigation", { name: "Main navigation" })
            .getByRole("link", { name: label, exact: true }),
        ).toHaveCount(originallyShown ? 0 : 1);
        if (label !== "Challenges") {
          await visitor.goto("/roadmap");
          await expect(
            visitor
              .getByRole("navigation", { name: "Mobile navigation" })
              .getByRole("link", { name: label, exact: true }),
          ).toHaveCount(originallyShown ? 0 : 1);
        }
      } finally {
        await page.reload();
        if ((await toggle.isChecked()) !== originallyShown)
          await toggle.click();
        await expect(toggle).toBeChecked({ checked: originallyShown });
      }
    }
  } finally {
    await visitor.close();
  }
});

// Support acts with current subject permissions, attributes writes, and rejects stale tabs after exit or expiry.
test("administrator can manage users and perform audited support actions", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const data = await fixture(),
    admin = data.users.find((u) => u.name === "admin")!,
    subject = data.users.find((u) => u.name === "ownerA")!,
    athlete = data.users.find((u) => u.name === "athlete2")!;
  await signIn(page, admin);
  await page.goto("/users");
  await page
    .getByLabel("Search names or emails", { exact: true })
    .fill(subject.email);
  await page.getByRole("button", { name: "Search users", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Manage ${subject.name} · ${subject.email}`,
      exact: true,
    })
    .click();
  const start = page.locator("form").filter({
    has: page.getByRole("button", {
      name: `Start support as ${subject.name}`,
      exact: true,
    }),
  });
  await start
    .getByLabel("Reason for this action", { exact: true })
    .fill("Troubleshoot promoter event creation");
  await start
    .getByRole("button", {
      name: `Start support as ${subject.name}`,
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("region", { name: "Administrator support session" }),
  ).toContainText(`Acting as ${subject.name}`);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "hub-support")?.httpOnly).toBe(true);
  expect((await page.request.get("/api/v1/me")).ok()).toBe(true);
  expect((await page.request.get("/api/v1/profile")).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/v1/profile/password-recovery", {
        headers: { Origin: origin },
        data: {},
      })
    ).status(),
  ).toBe(403);
  // The real operator's authority cannot be used to reset another account while impersonating.
  expect(
    (
      await page.request.post(`/api/v1/users/${athlete.id}/password-reset`, {
        headers: { Origin: origin },
        data: {
          method: "email",
          expectedVersion: 1,
          reason: "Support boundary test",
        },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.post("/api/v1/auth/password", {
        headers: { Origin: origin },
        data: { password: `Rejected-${randomUUID()}` },
      })
    ).status(),
  ).toBe(403);
  await page.goto("/tournaments/new");
  const supportName = `Support-created ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("Promoter", { exact: true }).selectOption(data.orgA);
  await page.getByLabel("Tournament name", { exact: true }).fill(supportName);
  await finishEmptyDraft(page);

  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/\/tournaments\/[0-9a-f-]{36}$/);
  const db = await localDatabase();
  try {
    const audit = (
      await db.query(
        "select actor_id,real_actor_id,support_session_id from app.audit_events a join app.tournaments t on t.id=a.tournament_id where t.name=$1 and a.action='tournament.created'",
        [supportName],
      )
    ).rows[0];
    expect(audit.actor_id).toBe(subject.id);
    expect(audit.real_actor_id).toBe(admin.id);
    expect(audit.support_session_id).toBeTruthy();
  } finally {
    await db.end();
  }
  const stale = await page.context().newPage();
  await stale.goto("/tournaments/new");
  await stale.getByLabel("Promoter", { exact: true }).selectOption(data.orgA);
  await stale
    .getByLabel("Tournament name", { exact: true })
    .fill("Stale support must not create");
  await stale
    .getByLabel("Reason for this action", { exact: true })
    .fill("Stale support boundary test");
  await finishEmptyDraft(stale);
  await page
    .getByRole("button", { name: "End support session", exact: true })
    .click();
  await expect(page).toHaveURL(/\/users$/);
  expect((await (await page.request.get("/api/v1/me")).json()).id).toBe(
    admin.id,
  );
  await stale.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    stale.getByRole("alert").filter({ hasText: "support session changed" }),
  ).toContainText("support session changed");
  await stale.close();
  await page
    .getByLabel("Search names or emails", { exact: true })
    .fill(athlete.email);
  await page.getByRole("button", { name: "Search users", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Manage ${athlete.name} · ${athlete.email}`,
      exact: true,
    })
    .click();
  const userContext = await browser.newContext(),
    userPage = await userContext.newPage();
  await signIn(userPage, athlete);
  try {
    let form = page.locator("form").filter({
      has: page.getByRole("button", {
        name: "Save user access",
        exact: true,
      }),
    });
    await form
      .getByLabel("Account status", { exact: true })
      .selectOption("deactivated");
    await form
      .getByLabel("Reason for this action", { exact: true })
      .fill("Deactivate synthetic browser user");
    await form
      .getByRole("button", { name: "Save user access", exact: true })
      .click();
    await expect
      .poll(async () => (await userPage.request.get("/api/v1/me")).status())
      .toBe(401);
    await page
      .getByRole("button", {
        name: `Manage ${athlete.name} · ${athlete.email}`,
        exact: true,
      })
      .click();
    form = page.locator("form").filter({
      has: page.getByRole("button", {
        name: "Save user access",
        exact: true,
      }),
    });
    await form
      .getByLabel("Account status", { exact: true })
      .selectOption("active");
    await form
      .getByLabel("Reason for this action", { exact: true })
      .fill("Restore synthetic browser user");
    await form
      .getByRole("button", { name: "Save user access", exact: true })
      .click();
    await expect
      .poll(async () => {
        const response = await page.request.post("/api/v1/users/search", {
          headers: { Origin: origin },
          data: { search: athlete.email, offset: 0 },
        });
        return (await response.json()).users[0].status;
      })
      .toBe("active");
    expect((await userPage.request.get("/api/v1/me")).status()).toBe(401);
    await signIn(userPage, athlete);
    expect((await userPage.request.get("/api/v1/me")).status()).toBe(200);
  } finally {
    await userContext.close();
  }
  // Expiry must retain the support boundary until explicit exit, even though the real administrator remains signed in.
  await page.goto("/users");
  await page
    .getByLabel("Search names or emails", { exact: true })
    .fill(subject.email);
  await page.getByRole("button", { name: "Search users", exact: true }).click();
  await page
    .getByRole("button", {
      name: `Manage ${subject.name} · ${subject.email}`,
      exact: true,
    })
    .click();
  const expiring = page.locator("form").filter({
    has: page.getByRole("button", {
      name: `Start support as ${subject.name}`,
      exact: true,
    }),
  });
  await expiring
    .getByLabel("Reason for this action", { exact: true })
    .fill("Verify expired support does not regain privileges");
  await expiring
    .getByRole("button", {
      name: `Start support as ${subject.name}`,
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const operator = await localDatabase();
  try {
    await operator.query(
      "update private.support_sessions set expires_at=now()-interval '1 second' where administrator_id=$1 and subject_id=$2 and ended_at is null",
      [admin.id, subject.id],
    );
  } finally {
    await operator.end();
  }
  expect((await page.request.get("/api/v1/me")).status()).toBe(401);
  expect(
    (await page.context().cookies()).some(
      (cookie) => cookie.name === "hub-support",
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Administrator support session" }),
  ).toContainText("expired or revoked");
  await page
    .getByRole("button", { name: "End support session", exact: true })
    .click();
  await expect(page).toHaveURL(/\/users$/);
  expect((await (await page.request.get("/api/v1/me")).json()).id).toBe(
    admin.id,
  );
});

// The mode belongs to one workspace URL. Staff permissions and the public event projection still govern every action.
test("tournament day mode focuses the current staff workspace across refresh and screen sizes", async ({
  page,
  browser,
}) => {
  const data = await fixture();
  await signIn(
    page,
    data.users.find((user) => user.name === "admin")!,
  );
  await page.goto(`/tournaments/${data.eventId}?view=brackets`);
  const toggle = page.getByRole("switch", { name: "Tournament day mode" });
  const areas = page.getByRole("navigation", { name: "Tournament areas" });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(
    areas.getByRole("button", { name: "Bracket management" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeHidden();
  await expect(areas.getByRole("button", { name: "Settings" })).toHaveCount(0);
  await areas.getByRole("button", { name: "Announcer & tables" }).click();
  await page.reload();
  await expect(toggle).toBeChecked();
  await expect(
    areas.getByRole("button", { name: "Announcer & tables" }),
  ).toHaveAttribute("aria-current", "page");
  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("navigation", { name: "Mobile navigation" }),
    ).toBeHidden();
    await expect(toggle).toBeVisible();
  }
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await expect(areas.getByRole("button", { name: "Settings" })).toBeVisible();
  const staff = await browser.newPage();
  try {
    await signIn(
      staff,
      data.users.find((user) => user.name === "scorekeeper")!,
    );
    await staff.goto(`/tournaments/${data.eventId}?mode=day&view=settings`);
    await expect(
      staff.getByRole("switch", { name: "Tournament day mode" }),
    ).toBeChecked();
    await expect(
      staff.getByRole("button", { name: "Staff & roles" }),
    ).toHaveCount(0);
    await expect(
      staff.getByRole("button", { name: "Bracket management" }),
    ).toBeVisible();
  } finally {
    await staff.close();
  }
  await page.goto(`/t/${data.eventId}?mode=day`);
  await expect(
    page.getByRole("navigation", { name: "Tournament areas" }),
  ).toBeVisible();
  await expect(toggle).toHaveCount(0);
});
