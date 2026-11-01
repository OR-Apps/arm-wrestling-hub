import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { clubInput } from "../fixtures/clubs";

const origin = "http://127.0.0.1:3000";
// Fresh synthetic accounts exercise normal cookies/app APIs; no owner credentials or remote data services are loaded.
async function account(context: BrowserContext, label: string) {
  const response = await context.request.post(`${origin}/api/v1/auth/sign-up`, {
    headers: { Origin: origin },
    data: {
      email: `club-${randomUUID()}@example.invalid`,
      password: `Synthetic-${randomUUID()}`,
      displayName: label,
    },
  });
  expect(response.ok()).toBe(true);
}
async function command(
  page: Page,
  id: string,
  suffix: string,
  data: Record<string, unknown>,
) {
  const response = await page.request.post(`/api/v1/clubs/${id}${suffix}`, {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data,
  });
  expect(response.ok()).toBe(true);
  return response.json();
}

test("club publish, private venue, membership approval/revocation, photo and recovery work through the app", async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(120000);
  const name = `Browser training club ${randomUUID().slice(0, 8)}`;
  await account(context, "Club browser owner");
  await page.goto("/clubs/new");
  await page.getByLabel("Club name", { exact: true }).fill(name);
  await page.getByLabel("City or town", { exact: true }).fill("Fixture city");
  await page
    .getByLabel("State, province or region", { exact: true })
    .fill("Fixture region");
  const pickers = page.locator(".club-location-picker");
  await pickers
    .nth(0)
    .getByText("Enter coordinates manually", { exact: true })
    .click();
  await page
    .getByLabel("Public club area latitude", { exact: true })
    .fill("38.123456");
  await page
    .getByLabel("Public club area longitude", { exact: true })
    .fill("-92.123456");
  await pickers
    .nth(0)
    .getByRole("button", { name: "Apply coordinates", exact: true })
    .click();
  await page
    .locator("#club-venue-address")
    .fill("Private synthetic venue browser only");
  await page
    .locator("#club-arrival")
    .fill("Private synthetic arrival browser only");
  await pickers
    .nth(1)
    .getByText("Enter coordinates manually", { exact: true })
    .click();
  await page
    .getByLabel("Practice venue pin latitude", { exact: true })
    .fill("38.166789");
  await page
    .getByLabel("Practice venue pin longitude", { exact: true })
    .fill("-92.188765");
  await pickers
    .nth(1)
    .getByRole("button", { name: "Apply coordinates", exact: true })
    .click();
  await page
    .getByLabel("Usual practice schedule", { exact: true })
    .fill("Wednesday evenings");
  await page
    .getByRole("button", { name: "Create and publish club", exact: true })
    .click();
  await expect(page).toHaveURL(/\/clubs\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").at(-1)!;
  await expect(page.getByText("Published club", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Private synthetic venue browser only", { exact: true }),
  ).toBeVisible();
  const member = await browser.newContext(),
    guest = await browser.newContext();
  try {
    const url = `${origin}/api/v1/clubs/${id}`;
    const publicCheck = async () => {
      const response = await guest.request.get(url);
      expect(response.ok()).toBe(true);
      expect(response.headers()["cache-control"]).toContain("no-store");
      const text = await response.text();
      for (const hidden of [
        "Private synthetic",
        "38.166789",
        "-92.188765",
        "user_id",
        "email",
        "birthDate",
      ])
        expect(text).not.toContain(hidden);
      const data = JSON.parse(text);
      expect(data.privateVenue).toBeNull();
      expect(data.club.location).toEqual({ latitude: 38.1, longitude: -92.1 });
      expect(
        await (await guest.request.get(`${origin}/clubs/${id}`)).text(),
      ).not.toContain("Private synthetic");
    };
    await publicCheck();
    await account(member, "Club browser member");
    const memberPage = await member.newPage();
    await memberPage.goto(`/clubs/${id}`);
    await memberPage
      .getByLabel(/If approved, my public puller profile/)
      .check();
    await memberPage
      .getByRole("button", { name: "Request to join", exact: true })
      .click();
    await expect(
      memberPage.getByText("Your join request is pending manager approval.", {
        exact: true,
      }),
    ).toBeVisible();
    expect(
      (await (await member.request.get(url)).json()).privateVenue,
    ).toBeNull();
    await page.reload();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(
      page.getByText("No pending requests.", { exact: true }),
    ).toBeVisible();
    await memberPage.reload();
    await expect(
      memberPage.getByText("Private synthetic venue browser only", {
        exact: true,
      }),
    ).toBeVisible();
    await publicCheck();
    // Photo decoding runs server-side after the ordinary image chooser; file metadata is not a public URL source.
    const sharp = (await import("sharp")).default;
    await page.getByLabel("Choose club photo", { exact: true }).setInputFiles({
      name: "synthetic.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 32, height: 32, channels: 3, background: "#22d3ee" },
      })
        .png()
        .toBuffer(),
    });
    await expect(
      page.getByRole("status").filter({ hasText: "Club photo saved." }),
    ).toBeVisible();
    expect(
      (await guest.request.get(`${url}/photo`)).headers()["content-type"],
    ).toBe("image/jpeg");
    const memberRow = page
      .locator(".club-member")
      .filter({ hasText: "Club browser member" });
    await memberRow
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await expect(memberRow).toHaveCount(0);
    await memberPage.reload();
    await expect(
      memberPage.getByText("Private synthetic venue browser only", {
        exact: true,
      }),
    ).toHaveCount(0);
    expect(
      (await (await member.request.get(url)).json()).privateVenue,
    ).toBeNull();
    await page
      .getByRole("button", { name: "Unpublish club", exact: true })
      .click();
    await expect(
      page.getByText("Draft · not listed", { exact: true }),
    ).toBeVisible();
    expect((await guest.request.get(url)).status()).toBe(404);
    await page
      .getByRole("button", { name: "Publish club", exact: true })
      .click();
    await expect(
      page.getByText("Published club", { exact: true }),
    ).toBeVisible();
    await page.locator(".club-owner-controls summary").click();
    await page.locator("#club-archive-confirm").fill(name);
    await page
      .getByRole("button", { name: "Archive club", exact: true })
      .click();
    await expect(
      page.getByText("Archived · not listed", { exact: true }),
    ).toBeVisible();
    expect((await guest.request.get(url)).status()).toBe(404);
    await page
      .getByRole("button", { name: "Restore as draft", exact: true })
      .click();
    await expect(
      page.getByText("Draft · not listed", { exact: true }),
    ).toBeVisible();
    expect((await guest.request.get(url)).status()).toBe(404);
  } finally {
    await member.close();
    await guest.close();
  }
});

test("discovery keeps usable results without Apple keys, handles GPS/units/retry and scopes map permissions", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await account(context, "Discovery browser fixture");
  const input = {
    ...clubInput(),
    name: `Discover fixture ${randomUUID().slice(0, 8)}`,
  };
  const created = await page.request.post("/api/v1/clubs", {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() },
    data: input,
  });
  expect(created.ok()).toBe(true);
  const id = (await created.json()).id;
  const providers: string[] = [];
  page.on("request", (request) => {
    if (/apple-mapkit/.test(request.url())) providers.push(request.url());
  });
  const response = await page.goto("/discover");
  expect(response?.headers()["permissions-policy"]).toContain(
    "geolocation=(self)",
  );
  expect(response?.headers()["content-security-policy"]).toContain(
    "wasm-unsafe-eval",
  );
  await page
    .getByRole("searchbox", { name: "Search clubs", exact: true })
    .fill(input.name);
  await page.getByRole("button", { name: "Search clubs", exact: true }).click();
  await expect(page.locator(".club-result")).toHaveCount(1);
  // The provider is genuinely unconfigured in this local test: assert fallback, without mocking a successful map.
  await expect(
    page.getByText("Map unavailable", { exact: true }),
  ).toBeVisible();
  expect(providers).toHaveLength(0);
  await context.grantPermissions(["geolocation"], { origin });
  await context.setGeolocation({ latitude: 38.1, longitude: -92.1 });
  await page.getByRole("button", { name: "Near me", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Nearest clubs", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".club-result-meta")).toContainText("mi");
  await page.getByRole("button", { name: "Kilometers", exact: true }).click();
  await expect(page.locator(".club-result-meta")).toContainText("km");
  await page.getByRole("button", { name: "25 km", exact: true }).click();
  await expect(page.locator(".club-result")).toHaveCount(1);
  await page.route("**/api/v1/discovery/search", (route) => route.abort());
  await page
    .getByRole("searchbox", { name: "Search clubs", exact: true })
    .fill("Network unavailable");
  await page.getByRole("button", { name: "Search clubs", exact: true }).click();
  await expect(page.locator("main [role='alert']")).toContainText(
    "Previous results are still shown",
  );
  await expect(page.locator(".club-result")).toHaveCount(1);
  await page.unroute("**/api/v1/discovery/search");
  await page.getByRole("button", { name: "Retry search", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No clubs found here yet", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search clubs", exact: true })
    .fill(input.name);
  await page.getByRole("button", { name: "Search clubs", exact: true }).click();
  await expect(page.locator(".club-result")).toHaveCount(1);
  for (const theme of ["dark", "light"]) {
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
    }, theme);
    for (const width of [1440, 430, 320]) {
      await page.setViewportSize({ width, height: 960 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      if (width < 900) {
        await page.getByRole("button", { name: "Map", exact: true }).click();
        await expect(
          page.getByRole("region", { name: "Club results", exact: true }),
        ).toBeHidden();
        await expect(
          page.getByText("Map unavailable", { exact: true }),
        ).toBeVisible();
        await page.getByRole("button", { name: "List", exact: true }).click();
        await expect(
          page.getByRole("region", { name: "Club results", exact: true }),
        ).toBeVisible();
      }
      await page.screenshot({
        path: `../.local/clubs-discover-${theme}-${width}.png`,
        fullPage: true,
      });
    }
  }
  const protectedPage = await page.goto("/tournaments");
  expect(protectedPage?.headers()["permissions-policy"]).toContain(
    "geolocation=()",
  );
  expect(protectedPage?.headers()["content-security-policy"]).not.toContain(
    "apple-mapkit",
  );
  const detail = await (await page.request.get(`/api/v1/clubs/${id}`)).json();
  await command(page, id, "/status", {
    action: "archive",
    expectedRevision: detail.club.revision,
    confirmation: input.name,
  });
});

// Anonymous return destinations survive the real sign-in form, and denied GPS leaves manual/name browsing available.
test("club creation preserves sign-in return, fits phones and discovery handles location denial", async ({
  page,
}) => {
  const fixture = JSON.parse(
    await readFile("../.local/e2e-fixture.json", "utf8"),
  );
  const user = fixture.users.find(
    (item: { name: string }) => item.name === "ownerA",
  );
  await page.goto("/clubs/new");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fclubs%2Fnew$/);
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/clubs\/new$/);
  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 960 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `../.local/clubs-editor-${width}.png`,
      fullPage: true,
    });
  }
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (
          _success: unknown,
          failure: (error: { code: number }) => void,
        ) => failure({ code: 1 }),
      },
    });
  });
  await page.goto("/discover");
  await page.getByRole("button", { name: "Near me", exact: true }).click();
  await expect(
    page.getByText("Location access was not available.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Distance & filters", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Kilometers", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Distance & filters", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Kilometers", exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("searchbox", { name: "Search clubs", exact: true }),
  ).toBeEditable();
});
