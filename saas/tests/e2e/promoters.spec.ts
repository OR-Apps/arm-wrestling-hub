import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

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

// Verify the complete opt-in -> owner announcement -> captured email -> confirmed opt-out flow without external delivery.
test("follow persists, promoter publishes and email unsubscribe requires confirmation", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const { base, promoter } = await fixtures();
  await page.goto(`/promoters/${promoter.slug}`);
  await page
    .getByRole("link", { name: "Sign in to follow", exact: true })
    .click();
  await signIn(page, "athlete", false);
  await expect(page).toHaveURL(new RegExp(`/promoters/${promoter.slug}$`));
  const name = promoter.profile.name;
  const unfollow = page.getByRole("button", {
    name: `Unfollow ${name}`,
    exact: true,
  });
  if (await unfollow.count()) await unfollow.click();
  await page
    .getByRole("button", { name: `Follow ${name}`, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: `Unfollow ${name}`, exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: `Unfollow ${name}`, exact: true }),
  ).toBeVisible();
  await page.goto("/organizations");
  await page.getByRole("button", { name: /^Following / }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const context = await browser.newContext(),
    owner = await context.newPage(),
    title = `Browser community news ${randomUUID().slice(0, 8)}`;
  try {
    await signIn(owner, "ownerA");
    await owner.goto(`/promoters/${promoter.slug}`);
    await owner
      .getByRole("link", { name: "Edit public profile", exact: true })
      .click();
    await expect(
      owner.getByLabel("Profile address", { exact: true }),
    ).toHaveAttribute("readonly", "");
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
        "Join our community for an evening of arm wrestling and new event announcements.",
      );
    await owner
      .getByRole("button", { name: "Publish update", exact: true })
      .click();
    await expect(
      owner.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
  const result = spawnSync(
    process.execPath,
    [
      "--env-file=.env.local",
      "--import",
      "tsx",
      "scripts/dispatch-promoter-emails.ts",
    ],
    { stdio: "pipe", windowsHide: true },
  );
  expect(
    result.status,
    "Local dispatch failed; private diagnostics suppressed.",
  ).toBe(0);
  const inbox = await (
      await page.request.get("http://127.0.0.1:54324/api/v1/messages")
    ).json(),
    athlete = base.users.find((u: { name: string }) => u.name === "athlete");
  const message = inbox.messages.find(
    (m: { Subject: string; To: { Address: string }[] }) =>
      m.Subject.includes(title) &&
      m.To.some((t) => t.Address === athlete.email),
  );
  expect(Boolean(message)).toBe(true);
  const body = await (
    await page.request.get(
      `http://127.0.0.1:54324/api/v1/message/${message.ID}`,
    )
  ).json();
  const token = String(body.HTML).match(
    /\/email-preferences\/([A-Za-z0-9_-]{43})/,
  )?.[1];
  expect(Boolean(token)).toBe(true);
  await page.goto(`/email-preferences/${token}`);
  const following = async () => {
    const response = await page.request.get("/api/v1/promoters");
    return (await response.json()).promoters.find(
      (p: { slug: string }) => p.slug === promoter.slug,
    ).following;
  };
  expect(await following()).toBe(true);
  await page
    .getByRole("button", { name: "Stop these email updates", exact: true })
    .click();
  await expect(page.locator("form [role=status]")).toContainText(
    "have stopped",
  );
  expect(await following()).toBe(false);
});
