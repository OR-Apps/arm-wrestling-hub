import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { EventSnapshot } from "../../src/contracts/tournament-view";
import { selectBracketClass } from "./tournament-ui";

const origin = "http://127.0.0.1:3000";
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
  const data = await snapshot(request, id);
  const reply = await request.post(`/api/v1/tournaments/${id}/commands`, {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: { expectedRevision: data.tournament.revision, command: operation },
  });
  expect(reply.ok(), await reply.text()).toBe(true);
  return reply.json();
}
async function pill(page: Page, group: string, value: string) {
  await page
    .getByRole("group", { name: group, exact: true })
    .getByRole("button", { name: value, exact: true })
    .click();
}

// Real UI acceptance joins the staged creation, enforced presets, review list, safe reshuffle, podium and public schedule/rules.
test("visible event filters, preset setup, entrant review and pre-start reshuffle work together", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(15000);
  const fixture = JSON.parse(
      await readFile("../.local/tournament-fixture.json", "utf8"),
    ),
    owner = fixture.users.find((u: { name: string }) => u.name === "ownerA");
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/tournaments/new");
  const name = "Event day filters " + randomUUID().slice(0, 8);
  await page.getByLabel("Tournament name", { exact: true }).fill(name);
  await page
    .getByLabel("Event visibility", { exact: true })
    .selectOption("unlisted");
  await page
    .getByRole("button", { name: "Continue to divisions", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Select no preset classes", exact: true })
    .click();
  await page.getByLabel("Include Amateur", { exact: true }).check();
  await page
    .getByLabel("Amateur weight set", { exact: true })
    .selectOption("detailed");
  await page.getByLabel("Include Masters", { exact: true }).check();
  await expect(page.locator(".preset-picker")).toContainText("166–176 lb");
  await expect(page.locator(".preset-picker")).toContainText("177–187 lb");
  await page
    .getByRole("button", { name: "Continue to schedule & review", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Use sample tournament-day schedule",
      exact: true,
    })
    .click();
  const rules =
    "READY GO. IFA rules apply as posted by the promoter. Supermatches choose their own rules.";
  await page.getByLabel("Tournament rules", { exact: true }).fill(rules);
  await expect(page.locator(".setup-review")).toContainText(
    "20 arm-specific classes",
  );
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/\/tournaments\/[a-f0-9-]{36}$/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!,
    initial = await snapshot(page.request, id);
  expect(initial.divisions).toHaveLength(20);
  expect(initial.tournament.agenda).toHaveLength(4);
  expect(initial.tournament.rules_text).toBe(rules);
  expect(
    initial.divisions
      .filter((d) => d.division_name === "Masters")
      .every((d) => d.min_age === 40),
  ).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Schedule", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Early weigh-in", { exact: true })).toBeVisible();
  await expect(page.getByText(rules, { exact: true })).toBeVisible();
  // Custom groups/eligibility remain available alongside the chosen presets; no legacy women's/amateur capability is lost.
  await page.getByRole("button", { name: "Classes", exact: true }).click();
  await page
    .getByLabel("Class name", { exact: true })
    .fill("Custom Woman Amateur — 160 lb");
  await page.getByLabel("Division", { exact: true }).selectOption("Woman");
  await page
    .getByLabel("Entry restriction", { exact: true })
    .selectOption("Women");
  await page
    .getByLabel("Experience level", { exact: true })
    .selectOption("Amateur");
  await page
    .getByLabel("Maximum weight (optional)", { exact: true })
    .fill("160");
  await page.getByRole("button", { name: "Add class", exact: true }).click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).divisions.length)
    .toBe(22);
  const custom = (await snapshot(page.request, id)).divisions.find(
    (d) => d.name === "Custom Woman Amateur — 160 lb",
  )!;
  expect(custom.category).toBe("Women");
  expect(custom.skill).toBe("Amateur");
  expect(custom.division_name).toBe("Woman");
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page
    .getByLabel("Registration change reason", { exact: true })
    .fill("Review preset classes before opening registration");
  await page
    .getByRole("button", { name: "Publish & open registration", exact: true })
    .click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).tournament.status)
    .toBe("registration_open");
  await page
    .getByRole("button", {
      name: "Add existing account or walk-in",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Walk-in / guest", exact: true })
    .click();
  for (const [index, weight] of [165.5, 170, 176].entries()) {
    await page
      .getByLabel("Competitor identity", { exact: true })
      .selectOption("");
    await page
      .getByLabel("Competitor display name", { exact: true })
      .fill(`Filter walk-in ${index + 1}`);
    const division = page
      .locator(".registration-division")
      .filter({ has: page.getByText("Amateur", { exact: true }) });
    const summary = division.locator("summary");
    const arms = division
      .getByRole("group", { name: "Amateur — 176 lb", exact: true })
      .getByRole("checkbox");
    if (!(await division.evaluate((el) => el.hasAttribute("open"))))
      await summary.click();
    await expect(arms).toHaveCount(2);
    for (const box of await arms.all()) await box.check();
    await summary.click();
    await expect(summary).toContainText("2 selected");
    if (index === 0) {
      // Working in another division must preserve both arms in the folded one.
      const masters = page.locator(".registration-division").filter({
        has: page.getByText("Masters", { exact: true }),
      });
      await masters.locator("summary").click();
      const extraArm = masters.getByRole("checkbox").first();
      await extraArm.check();
      await expect(masters.locator("summary")).toContainText("1 selected");
      await expect(summary).toContainText("2 selected");
      await extraArm.uncheck();
      await masters.locator("summary").click();
    }
    await page
      .getByLabel("Weight (private, when weight rules apply)", { exact: true })
      .fill(String(weight));
    await page
      .getByLabel(/I have permission to display this competitor/)
      .check();
    await page
      .getByRole("button", { name: "Register competitor", exact: true })
      .click();
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: `Saved for Filter walk-in ${index + 1}` }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Pullers", exact: true }).click();
  await expect(page.locator(".entrant-table tbody tr")).toHaveCount(6);
  await pill(page, "Arm", "Left");
  await pill(page, "Division", "Amateur");
  await pill(page, "Weight", "176 lb");
  await expect(page.locator(".entrant-table tbody tr")).toHaveCount(3);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Registered pullers", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".entrant-table tbody tr")).toHaveCount(3);
  await page.getByLabel("Find a competitor", { exact: true }).fill("walk-in 2");
  await expect(page.locator(".entrant-table tbody tr")).toHaveCount(1);
  await page.getByLabel("Find a competitor", { exact: true }).fill("");
  const rosterExport = await page.request.get(
    `/api/v1/tournaments/${id}/export?format=csv`,
  );
  expect(rosterExport.ok()).toBe(true);
  const csv = await rosterExport.text();
  expect(csv.split("\r\n")[0]).toContain(
    '"Division","Arm","Weight class","Class"',
  );
  expect(csv).toContain("Amateur");
  expect(csv).not.toContain("165.5");
  await page
    .getByRole("button", { name: "Bracket management", exact: true })
    .click();
  const right = initial.divisions.find(
    (d) => d.arm === "Right" && Number(d.max_weight) === 176,
  )!;
  await selectBracketClass(page, right);
  await pill(page, "Division", "Amateur");
  await pill(page, "Weight", "176 lb");
  await expect(page.locator(".bracket-class-choice")).toHaveCount(1);
  await expect(page.getByLabel("Class and arm", { exact: true })).toHaveCount(
    0,
  );
  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Create reviewed event-day draw");
  await page
    .getByRole("button", {
      name: "Start double-elimination bracket",
      exact: true,
    })
    .click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).brackets.length)
    .toBe(1);
  const old = (await snapshot(page.request, id)).brackets[0];
  await page
    .getByText("Reshuffle before the first match", { exact: true })
    .click();
  const reshuffle = page.locator("form").filter({
    has: page.getByRole("button", { name: "Reshuffle bracket", exact: true }),
  });
  await reshuffle
    .getByLabel("Reason for this action", { exact: true })
    .fill("Review a second unplayed random draw");
  await reshuffle
    .getByLabel("I reviewed the unplayed draw and want a new shuffle", {
      exact: true,
    })
    .check();
  await reshuffle
    .getByRole("button", { name: "Reshuffle bracket", exact: true })
    .click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).brackets[0].version)
    .toBe(2);
  const state = await snapshot(page.request, id);
  let bracket = state.brackets[0];
  expect(bracket.draw).not.toEqual(old.draw);
  await page.reload();
  await expect(
    page
      .getByRole("group", { name: "Weight", exact: true })
      .getByRole("button", { name: "176 lb", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const called = state.tables.find((c) => c.table_number !== null)!;
  await command(page.request, id, {
    type: "table.start",
    assignmentId: called.id,
  });
  await page.reload();
  await expect(
    page.getByText("Reshuffle before the first match", { exact: true }),
  ).toHaveCount(0);
  for (let i = 0; i < 10 && !bracket.graph.completed; i++) {
    const node = bracket.graph.nodes.find((n) => n.state === "ready")!;
    await command(page.request, id, {
      type: "match.score",
      bracketId: bracket.id,
      nodeKey: node.id,
      winnerId: node.p1,
    });
    bracket = (await snapshot(page.request, id)).brackets[0];
  }
  expect(bracket.graph.completed).toBe(true);
  await command(page.request, id, {
    type: "bracket.finalize",
    bracketId: bracket.id,
    reason: "Verify podium treatments",
  });
  const guest = await browser.newContext(),
    publicPage = await guest.newPage();
  try {
    await publicPage.goto(`/t/${id}/entrants`);
    await expect(publicPage.locator(".entrant-table tbody tr")).toHaveCount(6);
    await expect(
      publicPage.getByRole("columnheader", { name: "Check-in", exact: true }),
    ).toHaveCount(0);
    await pill(publicPage, "Arm", "Right");
    await expect(publicPage.locator(".entrant-table tbody tr")).toHaveCount(3);
    await publicPage.goto(`/t/${id}/results`);
    await selectBracketClass(publicPage, right);
    await expect(publicPage.locator(".podium-1")).toHaveCount(1);
    await expect(publicPage.locator(".podium-2")).toHaveCount(1);
    await expect(publicPage.locator(".podium-3")).toHaveCount(1);
    await mkdir("../.local", { recursive: true });
    await publicPage.screenshot({
      path: "../.local/event-setup-brackets-desktop.png",
      fullPage: true,
    });
    await publicPage
      .getByRole("button", {
        name: "Toggle light or dark appearance",
        exact: true,
      })
      .click();
    await publicPage.screenshot({
      path: "../.local/event-setup-brackets-light.png",
      fullPage: true,
    });
    await publicPage
      .getByRole("button", {
        name: "Toggle light or dark appearance",
        exact: true,
      })
      .click();
    for (const width of [430, 320]) {
      await publicPage.setViewportSize({ width, height: 932 });
      expect(
        await publicPage.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
    }
    await publicPage.screenshot({
      path: "../.local/event-setup-brackets-mobile.png",
      fullPage: true,
    });
    await publicPage.goto(`/t/${id}?view=overview`);
    await expect(publicPage.getByText(rules, { exact: true })).toBeVisible();
    await expect(
      publicPage.getByText("Early weigh-in", { exact: true }),
    ).toBeVisible();
  } finally {
    await guest.close();
  }
});
