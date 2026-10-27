import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

async function fixtures() {
  return {
    base: JSON.parse(await readFile("../.local/e2e-fixture.json", "utf8")),
    promoter: JSON.parse(
      await readFile("../.local/promoter-fixture.json", "utf8"),
    ),
  };
}
async function signIn(page: Page, name: string, goto = true) {
  const { base } = await fixtures(),
    user = base.users.find((u: { name: string }) => u.name === name);
  if (goto) await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  if (goto) await expect(page).toHaveURL(/\/dashboard$/);
}

// Visual acceptance uses supplied local logos; screenshots contain sample data only and stay ignored.
test("public promoter cards, socials, search and mobile layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/organizations");
  await expect(
    page.getByRole("heading", { name: "Promoters", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".promoter-card")).toHaveCount(9);
  await page.screenshot({
    path: "../.local/promoters-dark.png",
    fullPage: false,
  });
  await page
    .getByLabel("Search promoters", { exact: true })
    .fill("Armwrestling Showcase");
  const card = page.locator(".promoter-card");
  await expect(card).toHaveCount(1);
  for (const name of ["Facebook", "Instagram", "YouTube"]) {
    const link = card.getByRole("link", { name: new RegExp(name) });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(card.locator("img")).toBeVisible();
  await card.getByRole("link", { name: "View profile", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "About the promoter", exact: true }),
  ).toBeVisible();
  await page.goto("/organizations");
  await page
    .getByLabel("Search promoters", { exact: true })
    .fill("No such promoter 999999");
  await expect(
    page.getByRole("heading", { name: "No promoters found.", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Show all promoters", exact: true })
    .click();
  await page
    .getByLabel("Filter by location", { exact: true })
    .selectOption("Arizona");
  await expect(page.locator(".promoter-card")).toHaveCount(1);
  await page.getByLabel("Filter by location", { exact: true }).selectOption("");
  await page
    .getByRole("button", {
      name: "Toggle light or dark appearance",
      exact: true,
    })
    .click();
  await page.screenshot({
    path: "../.local/promoters-light.png",
    fullPage: false,
  });
  await page
    .getByRole("button", {
      name: "Toggle light or dark appearance",
      exact: true,
    })
    .click();
  await page.setViewportSize({ width: 430, height: 932 });
  await page.screenshot({
    path: "../.local/promoters-mobile.png",
    fullPage: false,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
});

// The deferred follow-email path has no active opt-in; ordinary profile editing/publication still works.
test("profile editing works while follow emails are in the backlog", async ({
  page,
  browser,
}) => {
  const { promoter } = await fixtures();
  await page.goto(`/promoters/${promoter.slug}`);
  await expect(
    page.getByRole("link", { name: /Follow emails.*Backlog/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Follow emails.*Backlog/ }).click();
  await expect(page).toHaveURL(/roadmap\?feature=promoter-follow-emails/);
  await expect(page.locator("#roadmap-promoter-follow-emails")).toContainText(
    "Backlog",
  );
  await signIn(page, "athlete");
  const denied = await page.request.post(
    `/api/v1/promoters/${promoter.organizationId}/follow`,
    { headers: { Origin: "http://127.0.0.1:3000" }, data: { following: true } },
  );
  expect(denied.status()).toBe(409);
  const context = await browser.newContext(),
    owner = await context.newPage(),
    title = `Browser community news ${randomUUID().slice(0, 8)}`;
  try {
    await signIn(owner, "ownerA");
    await owner.goto(`/promoters/${promoter.slug}`);
    await owner
      .getByRole("link", { name: "Edit public profile", exact: true })
      .click();
    await owner
      .getByLabel("Location", { exact: true })
      .fill("Southwest Missouri");
    await owner
      .getByRole("button", { name: "Save promoter profile", exact: true })
      .click();
    await expect(owner).toHaveURL(new RegExp(`/promoters/${promoter.slug}$`));
    await expect(owner.locator(".profile-hero-copy")).toContainText(
      "Southwest Missouri",
    );
    await owner.getByLabel("Update title", { exact: true }).fill(title);
    await owner
      .getByLabel("Update message", { exact: true })
      .fill(
        "This community update is published on the profile while emails stay deferred.",
      );
    await owner
      .getByRole("button", { name: "Publish update", exact: true })
      .click();
    await expect(
      owner.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(owner.locator("form [role=status]")).toContainText(
      "published on the promoter profile",
    );
  } finally {
    await context.close();
  }
});
