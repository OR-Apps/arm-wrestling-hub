import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import pg from "pg";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";

async function fixtures() {
  return {
    base: JSON.parse(
      await readFile("../.local/tournament-fixture.json", "utf8"),
    ),
    profiles: JSON.parse(
      await readFile("../.local/puller-fixture.json", "utf8"),
    ),
  };
}
async function signIn(page: Page, name: string) {
  const { base } = await fixtures(),
    u = base.users.find((u: { name: string }) => u.name === name);
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(u.email);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}

// Photographs, opt-in privacy, distinct reference identities and real profile navigation use the production UI.
test("puller profile editing, public directory, photo privacy and mobile profile", async ({
  page,
  browser,
}) => {
  const { profiles } = await fixtures();
  await signIn(page, "athlete");
  await page.goto("/profile");
  await page.getByLabel("Public name", { exact: true }).fill("Avery Ridge");
  await page
    .getByLabel("Nickname / tag name", { exact: true })
    .fill("The Ridge");
  await page.getByLabel("State / region", { exact: true }).fill("Missouri");
  await page
    .getByLabel("About your pulling", { exact: true })
    .fill(
      "Synthetic local profile for tournament acceptance. I pull both arms and enjoy helping new pullers find their first event.",
    );
  await page
    .getByLabel("Facebook link", { exact: true })
    .fill("https://www.facebook.com/example-puller");
  await page.getByLabel("Publish my puller profile", { exact: true }).check();
  await page
    .getByRole("button", { name: "Save puller profile", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Puller profile saved." }),
  ).toBeVisible();
  const photograph = await sharp({
    create: { width: 192, height: 192, channels: 3, background: "#6754c4" },
  })
    .jpeg()
    .toBuffer();
  await page.getByLabel("Profile photograph", { exact: true }).setInputFiles({
    name: "synthetic-profile.jpg",
    mimeType: "image/jpeg",
    buffer: photograph,
  });
  await expect(
    page.getByText("Photograph saved.", { exact: true }),
  ).toBeVisible();
  const guestContext = await browser.newContext(),
    guest = await guestContext.newPage();
  try {
    await guest.goto(`/pullers/${profiles.a}`);
    await expect(
      guest.getByRole("heading", { name: "Avery Ridge", exact: true }),
    ).toBeVisible();
    await expect(guest.getByText("“The Ridge”", { exact: true })).toBeVisible();
    await expect(
      guest.getByRole("img", {
        name: "Avery Ridge's profile photograph",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      guest.getByRole("link", {
        name: "Avery Ridge on Facebook (opens in a new tab)",
        exact: true,
      }),
    ).toHaveAttribute("href", "https://www.facebook.com/example-puller");
    await expect(guest.locator("main")).not.toContainText("+14175550123");
    await guest.screenshot({
      path: "../.local/puller-profile-desktop.png",
      fullPage: true,
    });
    await guest.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });
    await guest.screenshot({
      path: "../.local/puller-profile-light.png",
      fullPage: true,
    });
    await guest.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await guest.setViewportSize({ width: 430, height: 932 });
    await guest.screenshot({
      path: "../.local/puller-profile-mobile.png",
      fullPage: true,
    });
    expect(
      await guest.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page
      .getByLabel("Publish my puller profile", { exact: true })
      .uncheck();
    await page
      .getByRole("button", { name: "Save puller profile", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Puller profile saved." }),
    ).toBeVisible();
    expect(
      (await guest.request.get(`/api/v1/pullers/${profiles.a}/photo`)).status(),
    ).toBe(404);
    expect(
      (await guest.request.get(`/api/v1/pullers/${profiles.a}`)).status(),
    ).toBe(404);
    await page.getByLabel("Publish my puller profile", { exact: true }).check();
    await page
      .getByRole("button", { name: "Save puller profile", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Puller profile saved." }),
    ).toBeVisible();
    await guest.goto("/pullers?q=Avery");
    const ownCard = guest.locator(
      `.community-puller-card[href="/pullers/${profiles.a}"]`,
    );
    await expect(ownCard).toHaveCount(1);
    await ownCard.click();
    await expect(guest).toHaveURL(`/pullers/${profiles.a}`);
    await guest.goto("/pullers?view=samples");
    await guest.locator(".puller-card").first().click();
    await expect(guest).toHaveURL(/\/pullers\/samples\/[0-9a-f-]{36}$/);
    await expect(
      guest.getByText("Sample puller", { exact: true }),
    ).toBeVisible();
    await expect(guest.locator(".notice")).toContainText(
      "sample reference record",
    );
    await expect(
      guest.getByRole("button", { name: "Request a supermatch", exact: true }),
    ).toHaveCount(0);
  } finally {
    await guestContext.close();
  }
});

// Requests, recipient-only responses and agreed public activity must never create a score or fabricated win.
test("supermatch challenge request, acceptance and withdrawal work across two accounts", async ({
  page,
  browser,
}) => {
  const { profiles } = await fixtures();
  await signIn(page, "athlete");
  await page.goto(`/pullers/${profiles.b}`);
  await page
    .getByRole("button", { name: "Request a supermatch", exact: true })
    .click();
  await page.getByLabel("Challenge arm", { exact: true }).selectOption("Left");
  // Retained challenge history must not make a later acceptance run select multiple cards.
  const message = `Browser challenge: see you at the table. ${randomUUID()}`;
  await page.getByLabel("Your challenge", { exact: true }).fill(message);
  await page
    .getByRole("button", { name: "Send challenge", exact: true })
    .click();
  await expect(page).toHaveURL(/challenges$/);
  await page.getByRole("button", { name: "Sent", exact: true }).click();
  const sent = page.locator(".challenge-card").filter({ hasText: message });
  await expect(sent).toContainText("pending");
  await expect(
    sent.getByRole("button", { name: "Accept challenge", exact: true }),
  ).toHaveCount(0);
  const otherContext = await browser.newContext(),
    other = await otherContext.newPage();
  try {
    await signIn(other, "athlete2");
    await other.goto("/challenges");
    const received = other
      .locator(".challenge-card")
      .filter({ hasText: message });
    await received
      .getByRole("button", { name: "Accept challenge", exact: true })
      .click();
    await expect(received).toContainText("Accepted");
    await page.goto(`/pullers/${profiles.a}`);
    await expect(
      page.getByRole("heading", {
        name: "Left arm challenge accepted",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByText("Accepted agreement · No result recorded", {
        exact: true,
      }),
    ).toBeVisible();
    await other.goto("/challenges");
    const accepted = other
      .locator(".challenge-card")
      .filter({ hasText: message });
    await accepted
      .getByRole("button", { name: "Withdraw acceptance", exact: true })
      .click();
    await expect(accepted).toContainText("Cancelled");
  } finally {
    await otherContext.close();
  }
});

// Affiliation is a reviewed public association; verify the actual membership count independently of UI labels.
test("puller requests a promoter affiliation and promoter approves without granting staff access", async ({
  page,
  browser,
}) => {
  const { profiles, base } = await fixtures();
  await signIn(page, "athlete2");
  await page.goto("/profile");
  await page
    .getByText("Request a promoter affiliation", { exact: true })
    .click();
  await page
    .getByLabel("Choose a promoter", { exact: true })
    .selectOption(profiles.orgA);
  await page
    .getByRole("button", { name: "Request affiliation", exact: true })
    .click();
  await expect(
    page.locator(".affiliation-request").filter({ hasText: "pending" }),
  ).toBeVisible();
  const managerContext = await browser.newContext(),
    manager = await managerContext.newPage();
  try {
    await signIn(manager, "ownerA");
    await manager.goto("/organizations");
    const request = manager
      .locator(".affiliation-request")
      .filter({ hasText: "Profile browser B" })
      .filter({ hasText: "pending" });
    await request
      .getByRole("button", { name: "Save affiliation decision", exact: true })
      .click();
    await expect(request).toHaveCount(0);
    await page.goto(`/pullers/${profiles.b}`);
    await expect(
      page.getByText("Approved affiliation", { exact: true }),
    ).toBeVisible();
    const settings = parseEnv(await readFile(".env.local", "utf8"));
    if (!settings.MIGRATION_DATABASE_URL)
      throw Error("Missing local test operator connection.");
    if (
      !["127.0.0.1", "localhost"].includes(
        new URL(settings.MIGRATION_DATABASE_URL).hostname,
      )
    )
      throw Error("Local test DB only");
    const db = new pg.Client({
      connectionString: settings.MIGRATION_DATABASE_URL,
    });
    await db.connect();
    try {
      const u = base.users.find((u: { name: string }) => u.name === "athlete2");
      expect(
        (
          await db.query(
            "select count(*) from app.organization_memberships where user_id=$1 and organization_id=$2",
            [u.id, profiles.orgA],
          )
        ).rows[0].count,
      ).toBe("0");
    } finally {
      await db.end();
    }
    await page.goto("/profile");
    await page
      .locator(".affiliation-request")
      .filter({ hasText: "approved" })
      .getByRole("button", { name: "Withdraw affiliation", exact: true })
      .click();
    await expect(
      page
        .locator(".affiliation-request")
        .filter({ hasText: "withdrawn" })
        .first(),
    ).toBeVisible();
  } finally {
    await managerContext.close();
  }
});
