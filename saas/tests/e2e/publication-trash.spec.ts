import { test, expect, type Page } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { EventSnapshot } from "../../src/contracts/tournament-view";

type User = { name: string; email: string; password: string };
async function signIn(page: Page, user: User) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
async function snapshot(page: Page, id: string) {
  const response = await page.request.get(`/api/v1/tournaments/${id}`);
  expect(response.ok()).toBe(true);
  return response.json() as Promise<EventSnapshot>;
}

// The real public browse path must work for a second account, and cleanup must preserve its entries for restoration.
test("create and open, browse and register, then delete and restore a tournament", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  const fixture = JSON.parse(
    await readFile("../.local/tournament-fixture.json", "utf8"),
  ) as { users: User[]; orgA: string };
  await signIn(
    page,
    fixture.users.find((u) => u.name === "ownerA")!,
  );
  await page.goto("/tournaments/new");
  const name = "Publication browser " + randomUUID().slice(0, 8);
  await page.getByLabel("Tournament name", { exact: true }).fill(name);
  // This browser fixture stays ahead of retained far-future events on the bounded public discovery page.
  await page
    .getByLabel("Starts at", { exact: true })
    .fill(new Date(Date.now() + 7200000).toISOString().slice(0, 16));
  await page
    .getByLabel("Event visibility", { exact: true })
    .selectOption("public");
  await page
    .getByRole("button", { name: "Continue to divisions", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Select no preset classes", exact: true })
    .click();
  await page.getByLabel("Include Youth", { exact: true }).check();
  await page
    .getByRole("button", { name: "Continue to schedule & review", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create & open registration", exact: true })
    .click();
  await expect(page).toHaveURL(/\/tournaments\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const availability = page.getByRole("region", {
    name: "Tournament status and visibility",
  });
  await expect(availability).toContainText("Registration open");
  await expect(availability).toContainText("Live · public tournament list");
  await expect(page.locator(".connection-badge")).toContainText("Connected");
  const context = await browser.newContext(),
    puller = await context.newPage();
  try {
    await signIn(
      puller,
      fixture.users.find((u) => u.name === "athlete")!,
    );
    await puller.goto("/tournaments");
    await expect(
      puller.getByRole("link", { name: "Browse tournaments", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await puller
      .getByRole("link", { name: "Registration open", exact: true })
      .click();
    const card = puller.locator(".event-card").filter({ hasText: name });
    await expect(card).toContainText("Online registration open");
    await card.click();
    await puller
      .getByRole("button", { name: "Registration", exact: true })
      .click();
    await puller
      .getByLabel("Competitor display name", { exact: true })
      .fill("Publication browser puller");
    const current = await snapshot(page, id);
    await puller.getByLabel("Eligibility declaration").selectOption("Youth");
    await puller
      .getByLabel(/Birth date \(private/)
      .fill(`0101${new Date().getFullYear() - 12}`);
    await puller.getByLabel(/Guardian name/).fill("Test guardian");
    await puller.getByLabel(/Guardian confirms/).check();
    // Keep every arm folded until requested, including at the narrowest supported width.
    for (const width of [1280, 430, 320]) {
      await puller.setViewportSize({ width, height: 900 });
      const details = puller.locator(".registration-division");
      await expect(details.locator("input").first()).toBeHidden();
      await details.locator("summary").focus();
      await puller.keyboard.press("Enter");
      await expect(details.locator("input").first()).toBeVisible();
      expect(
        await puller.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await puller.keyboard.press("Enter");
    }
    await puller.locator(".registration-division summary").click();
    for (const division of current.divisions) {
      await puller
        .getByRole("group", { name: division.name, exact: true })
        .getByRole("checkbox", { name: new RegExp(division.arm + " arm") })
        .check();
    }
    await puller
      .getByLabel("Weight (private, when weight rules apply)", { exact: true })
      .fill("150");
    await puller
      .getByLabel(/I have permission to display this competitor/)
      .check();
    await puller
      .getByRole("button", {
        name: "Register for selected classes",
        exact: true,
      })
      .click();
    await expect(
      puller.getByRole("heading", { name: "Your entries", exact: true }),
    ).toBeVisible();
    await expect
      .poll(async () => (await snapshot(page, id)).entries.length)
      .toBe(2);
    await puller.reload();
    await expect(puller.getByLabel("Eligibility declaration")).toHaveValue(
      "Youth",
    );
    await expect(
      puller.getByRole("heading", { name: "Delete tournament", exact: true }),
    ).toHaveCount(0);
    await page.bringToFront();
    // Wait for the owner's visible revision after the other account's registration; stale writes must remain rejected.
    await expect(page.locator(".connection-badge")).toContainText(
      `revision ${(await snapshot(page, id)).tournament.revision}`,
    );
    // Lifecycle buttons use the same authoritative transitions as the API, with explicit application and reason.
    const status = page.locator("#tournament-status-controls");
    await expect(status.locator("select")).toHaveCount(0);
    await status
      .getByRole("button", { name: "Registration closed", exact: true })
      .click();
    await status
      .getByLabel("Reason for this action", { exact: true })
      .fill("Close browser registration for cleanup review");
    await status
      .getByRole("button", { name: "Change tournament status", exact: true })
      .click();
    await expect
      .poll(async () => (await snapshot(page, id)).tournament.status)
      .toBe("registration_closed");
    await status
      .getByRole("button", { name: "Registration open", exact: true })
      .click();
    await status
      .getByLabel("Reason for this action", { exact: true })
      .fill("Reopen browser registration before cleanup");
    await status
      .getByRole("button", { name: "Change tournament status", exact: true })
      .click();
    await expect
      .poll(async () => (await snapshot(page, id)).tournament.status)
      .toBe("registration_open");
    await mkdir("../.local", { recursive: true });
    for (const width of [1440, 430, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `../.local/publication-status-${width}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    // Promoter tools must preserve staff discovery after the general landing page becomes public browsing.
    await page.goto("/organizations");
    await page
      .locator(`a[href="/tournaments?scope=manage&promoter=${fixture.orgA}"]`)
      .click();
    await expect(
      page.getByRole("link", { name: "Staff workspaces", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.locator(".event-card").filter({ hasText: name }),
    ).toBeVisible();
    await page.goto(`/tournaments/${id}`);
    await page.getByText("Delete this tournament…", { exact: true }).click();
    await page
      .getByLabel("Type the tournament name to confirm", { exact: true })
      .fill("Wrong event");
    await page
      .getByLabel("Deletion reason", { exact: true })
      .fill("Clean up synthetic browser tournament");
    await page
      .getByRole("button", { name: "Move tournament to Trash", exact: true })
      .click();
    await expect(
      page.locator(".tournament-delete").getByRole("alert"),
    ).toContainText("tournament name");
    await page
      .getByLabel("Type the tournament name to confirm", { exact: true })
      .fill(name);
    await page
      .getByRole("button", { name: "Move tournament to Trash", exact: true })
      .click();
    await expect(page).toHaveURL(/\/tournaments\?scope=trash$/);
    const trashed = page.getByRole("article").filter({ hasText: name });
    await expect(trashed).toContainText("2 entries");
    expect(
      (await puller.request.get(`/api/v1/tournaments/${id}`)).status(),
    ).toBe(404);
    await puller.goto("/tournaments?scope=entries");
    await expect(
      puller.locator(".event-card").filter({ hasText: name }),
    ).toHaveCount(0);
    await page.bringToFront();
    await trashed
      .locator("summary")
      .filter({ hasText: "Restore tournament" })
      .click();
    await trashed
      .getByLabel("Type the tournament name to restore", { exact: true })
      .fill(name);
    await trashed
      .getByLabel("Restoration reason", { exact: true })
      .fill("Restore synthetic browser tournament and review roster");
    await trashed
      .getByRole("button", { name: "Restore tournament", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/${id}$`));
    await expect(availability).toContainText("Registration closed");
    const restored = await snapshot(page, id);
    expect(restored.entries).toHaveLength(2);
    expect(restored.tournament.status).toBe("registration_closed");
    await page.screenshot({
      path: "../.local/publication-restored.png",
      fullPage: true,
    });
  } finally {
    await context.close();
  }
});
