import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
async function signIn(page: Page, name: string) {
  const fixture = JSON.parse(
      await readFile("../.local/e2e-fixture.json", "utf8"),
    ),
    user = fixture.users.find((u: { name: string }) => u.name === name);
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}
// Public progress, status filtering and reference samples are exercised independently of operator-only source files.
test("roadmap milestones, deferred emails and sample catalogs work on desktop/mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/roadmap");
  await expect(
    page.getByRole("heading", { name: "Roadmap", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Manage roadmap", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Expand all", exact: true }).click();
  await expect(page.locator("#roadmap-promoter-follow-emails")).toContainText(
    "Backlog",
  );
  await page.screenshot({
    path: "../.local/roadmap-desktop.png",
    fullPage: false,
  });
  await page
    .getByLabel("Filter roadmap status", { exact: true })
    .selectOption("backlog");
  await expect(page.locator(".roadmap-item")).toHaveCount(3);
  await page
    .getByLabel("Search roadmap", { exact: true })
    .fill("Follow emails");
  await expect(page.locator(".roadmap-item")).toHaveCount(1);
  await page
    .getByLabel("Search roadmap", { exact: true })
    .fill("no-feature-matches");
  await expect(
    page.getByRole("heading", {
      name: "No matching roadmap items",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto("/roadmap?feature=promoter-follow-emails");
  await expect(page.locator("#roadmap-promoter-follow-emails")).toBeVisible();
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({
    path: "../.local/roadmap-mobile.png",
    fullPage: false,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  const fixture = JSON.parse(
    await readFile("../.local/roadmap-fixture.json", "utf8"),
  );
  await page.goto("/events");
  await page
    .getByLabel("Search sample events", { exact: true })
    .fill(fixture.search);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator(".sample-event-card")).toHaveCount(1);
  await page.locator(".sample-event-card").click();
  await expect(
    page.getByRole("heading", { name: fixture.eventName, exact: true }),
  ).toBeVisible();
  await expect(page.locator(".notice")).toContainText(
    "registrations, brackets",
  );
  const id = page.url().split("/").at(-1);
  expect(
    (await page.request.get(`/api/v1/public/tournaments/${id}`)).status(),
  ).toBe(404);
  await page.goto("/pullers?view=samples");
  await page.getByLabel("Search pullers", { exact: true }).fill(fixture.search);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator(".puller-card")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: fixture.pullerName, exact: true }),
  ).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});
// Administrator changes use revisions, audit reasons and public/private visibility through the actual forms.
test("administrator can track a feature and keep internal items private", async ({
  page,
  browser,
}) => {
  await signIn(page, "admin");
  await page.goto("/roadmap");
  await page
    .getByRole("button", { name: "Manage roadmap", exact: true })
    .click();
  const title = `Browser roadmap ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("Feature title", { exact: true }).fill(title);
  await page
    .getByLabel("Feature description", { exact: true })
    .fill("A reversible synthetic roadmap item for browser acceptance.");
  await page.getByLabel("Availability", { exact: true }).selectOption("local");
  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Track a synthetic roadmap feature");
  await page
    .getByRole("button", { name: "Add roadmap item", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  const item = page
    .locator(".roadmap-item")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(item).toContainText("Local preview");
  await item.getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByLabel("Feature status", { exact: true })
    .selectOption("backlog");
  await page.getByLabel("Show on public roadmap", { exact: true }).uncheck();
  await page
    .getByLabel("Reason for this action", { exact: true })
    .fill("Keep this test item internal");
  await page
    .getByRole("button", { name: "Save roadmap item", exact: true })
    .click();
  await expect(item).toContainText("Private");
  const context = await browser.newContext(),
    guest = await context.newPage();
  try {
    await guest.goto("/roadmap");
    await guest
      .getByRole("button", { name: "Expand all", exact: true })
      .click();
    await expect(
      guest.getByRole("heading", { name: title, exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
