import { finishEmptyDraft } from "./tournament-ui";
import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { EventSnapshot } from "../../src/contracts/tournament-view";

type User = { id: string; name: string; email: string; password: string };
async function fixture() {
  return JSON.parse(
    await readFile("../.local/registration-workflow-fixture.json", "utf8"),
  ) as {
    privateEventId: string;
    privateEventName: string;
    users: User[];
    target: User;
  };
}
async function signIn(page: Page, user: User) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
async function snapshot(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/v1/tournaments/${id}`);
  expect(response.ok()).toBe(true);
  return response.json() as Promise<EventSnapshot>;
}

// Exercise the actual promoter path and verify the selected account sees the same entries, without creating hosted/test credentials in source.
test("promoter opens a draft and adds an existing account across both arms", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const data = await fixture(),
    owner = data.users.find((user) => user.name === "ownerA")!;
  await signIn(page, owner);
  await page.goto("/tournaments/new");
  const title = `Registration workflow ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("Tournament name", { exact: true }).fill(title);
  await finishEmptyDraft(page);
  await page
    .getByText("Registration waiver (optional)", { exact: true })
    .click();
  await page
    .getByLabel("Tournament waiver (optional)", { exact: true })
    .fill(
      "Synthetic browser waiver: participant or guardian acceptance is required.",
    );
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/\/tournaments\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  await expect(
    page.getByRole("button", {
      name: "Publish & open registration",
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Review classes", exact: true })
    .click();
  await page.getByLabel("Class name", { exact: true }).fill("Workflow Open");
  await page.getByRole("button", { name: "Add class", exact: true }).click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).divisions.length)
    .toBe(2);
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page
    .getByLabel("Registration change reason", { exact: true })
    .fill("Reviewed classes, waiver and registration details");
  const before = (await snapshot(page.request, id)).tournament.revision;
  await page
    .getByRole("button", { name: "Publish & open registration", exact: true })
    .click();
  await expect
    .poll(async () => (await snapshot(page.request, id)).tournament.status)
    .toBe("registration_open");
  expect((await snapshot(page.request, id)).tournament.revision).toBe(
    before + 1,
  );
  // A user's own new entry prefills its saved date, but staff account selection must not expose that account value.
  const personalContext = await browser.newContext(),
    personalPage = await personalContext.newPage();
  try {
    await signIn(personalPage, data.target);
    const me = await (await personalPage.request.get("/api/v1/me")).json();
    const saved = await personalPage.request.post("/api/v1/profile", {
      headers: { Origin: "http://127.0.0.1:3000" },
      data: { displayName: me.displayName, birthDate: "1990-07-04" },
    });
    expect(saved.ok()).toBe(true);
    await personalPage.goto(`/t/${id}/register`);
    await expect(
      personalPage.getByLabel("Birth date (private, when age rules apply)", {
        exact: true,
      }),
    ).toHaveValue("07041990");
  } finally {
    await personalContext.close();
    await page.bringToFront();
  }
  await page
    .getByRole("button", {
      name: "Add existing account or walk-in",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Existing account", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByLabel("Search existing accounts", { exact: true })
    .fill(data.target.name);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/registration-accounts/search") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Search accounts", exact: true })
    .click();
  const search = await (await responsePromise).json();
  expect(search.accounts).toHaveLength(1);
  const record = search.accounts[0];
  expect(record).not.toHaveProperty("email");
  expect(record).not.toHaveProperty("user_id");
  expect(JSON.stringify(record)).not.toContain(data.target.id);
  await page
    .locator(".account-result")
    .filter({ hasText: data.target.name })
    .click();
  await expect(
    page.getByLabel("Competitor display name", { exact: true }),
  ).toHaveValue(data.target.name);
  // Switching identity clears prior consent, so it cannot silently carry over to another registration.
  await page.getByLabel(/I have permission to display this competitor/).check();
  await page
    .getByRole("button", { name: "Choose another account", exact: true })
    .click();
  await expect(
    page.getByLabel(/I have permission to display this competitor/),
  ).not.toBeChecked();
  await page
    .locator(".account-result")
    .filter({ hasText: data.target.name })
    .click();
  await page.locator(".registration-division summary").click();
  for (const box of await page.locator(".division-picker input").all())
    await box.check();
  await page.getByLabel(/I accept this waiver/).check();
  await page.getByLabel(/I have permission to display this competitor/).check();
  // The typed date rejects non-digits, overlength input and impossible dates before any registration is saved.
  const birth = page.getByLabel("Birth date (private, when age rules apply)", {
    exact: true,
  });
  await expect(birth).toHaveAttribute("type", "text");
  await expect(birth).toHaveAttribute("inputmode", "numeric");
  await expect(birth).toHaveAttribute("maxlength", "8");
  await birth.pressSequentially("letters");
  await expect(birth).toHaveValue("");
  await birth.pressSequentially("123119901234");
  await expect(birth).toHaveValue("12311990");
  await birth.fill("02291900");
  await expect
    .poll(() =>
      birth.evaluate((input: HTMLInputElement) => input.validity.valid),
    )
    .toBe(false);
  await page
    .getByRole("button", { name: "Register competitor", exact: true })
    .click();
  expect((await snapshot(page.request, id)).entries).toHaveLength(0);
  await birth.fill("0229200");
  await expect
    .poll(() =>
      birth.evaluate((input: HTMLInputElement) => input.validity.valid),
    )
    .toBe(false);
  await birth.selectText();
  await birth.evaluate((input) => {
    const clipboard = new DataTransfer();
    clipboard.setData("text/plain", "02/29/2000");
    input.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: clipboard,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(birth).toHaveValue("02292000");
  await page
    .getByRole("button", { name: "Register competitor", exact: true })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: `Saved for ${data.target.name}` }),
  ).toBeVisible();
  const current = await snapshot(page.request, id);
  await expect(birth).toHaveValue("02292000");
  const privateDetails = await page.request.get(
    `/api/v1/tournaments/${id}/participants/${current.participants[0].id}`,
  );
  expect(privateDetails.ok()).toBe(true);
  expect((await privateDetails.json()).details.birth_date).toBe("2000-02-29");
  const publicDetails = await page.request.get(
    `/api/v1/public/tournaments/${id}`,
  );
  expect(publicDetails.ok()).toBe(true);
  expect(await publicDetails.text()).not.toContain("2000-02-29");
  expect(current.participants).toHaveLength(1);
  expect(current.participants[0].account_linked).toBe(true);
  expect(current.entries).toHaveLength(2);
  const entrant = await browser.newContext(),
    userPage = await entrant.newPage();
  try {
    await signIn(userPage, data.target);
    expect(
      (await (await userPage.request.get("/api/v1/profile")).json()).birthDate,
    ).toBe("1990-07-04");
    await userPage.goto("/tournaments?scope=entries");
    const card = userPage.locator(".event-card").filter({ hasText: title });
    await expect(card).toContainText("2 active class entries");
    await card.click();
    await userPage
      .getByRole("button", { name: "Registration", exact: true })
      .click();
    await expect(
      userPage.getByRole("heading", { name: "Your entries", exact: true }),
    ).toBeVisible();
    await expect(userPage.locator(".division-picker input")).toHaveCount(2);
    await expect(
      userPage.getByLabel("Birth date (private, when age rules apply)", {
        exact: true,
      }),
    ).toHaveValue("02292000");
    const registrationRevision = (await snapshot(page.request, id)).tournament
      .revision;
    const me = await (await userPage.request.get("/api/v1/me")).json();
    const changed = await userPage.request.post("/api/v1/profile", {
      headers: { Origin: "http://127.0.0.1:3000" },
      data: { displayName: me.displayName, birthDate: "1991-07-04" },
    });
    expect(changed.ok()).toBe(true);
    await userPage.reload();
    await userPage
      .getByRole("button", { name: "Registration", exact: true })
      .click();
    await expect(
      userPage.getByLabel("Birth date (private, when age rules apply)", {
        exact: true,
      }),
    ).toHaveValue("02292000");
    expect((await snapshot(page.request, id)).tournament.revision).toBe(
      registrationRevision,
    );
    for (const box of await userPage.locator(".division-picker input").all())
      await expect(box).toBeDisabled();
    // Return the staff window to the foreground before testing its next command; the entrant's window was active above.
    await page.bringToFront();
    await page
      .getByLabel("Registration change reason", { exact: true })
      .fill("Close reviewed registration period");
    const closeReply = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/tournaments/${id}/commands`) &&
        response.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Close registration", exact: true })
      .click();
    const closed = await closeReply;
    expect(closed.ok(), await closed.text()).toBe(true);
    await expect
      .poll(async () => (await snapshot(page.request, id)).tournament.status)
      .toBe("registration_closed");
    await userPage.reload();
    await userPage
      .getByRole("button", { name: "Registration", exact: true })
      .click();
    await expect(
      userPage.getByRole("heading", {
        name: "Registration is closed",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      userPage.getByRole("button", {
        name: "Register for selected classes",
        exact: true,
      }),
    ).toHaveCount(0);
    await page
      .getByLabel("Registration change reason", { exact: true })
      .fill("Reopen reviewed registration period");
    await page
      .getByRole("button", { name: "Reopen registration", exact: true })
      .click();
    await expect
      .poll(async () => (await snapshot(page.request, id)).tournament.status)
      .toBe("registration_open");
  } finally {
    await entrant.close();
  }
  await page.setViewportSize({ width: 430, height: 932 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await mkdir("../.local", { recursive: true });
  await page.screenshot({
    path: "../.local/registration-workflow-mobile.png",
    fullPage: true,
  });
});

test("a linked entrant sees only their private event registration and cannot open the public URL", async ({
  page,
  browser,
}) => {
  const data = await fixture();
  await signIn(page, data.target);
  await page.goto("/tournaments?scope=entries");
  await page
    .locator(".event-card")
    .filter({ hasText: data.privateEventName })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/tournaments/${data.privateEventId}`),
  );
  await page.getByRole("button", { name: "Registration", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Your tournament registration",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your entries", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Register for selected classes",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Brackets & results", exact: true }),
  ).toHaveCount(0);
  // Wait through a real poll to prove the own-registration endpoint remains usable rather than becoming an offline stale screen.
  await page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/v1/tournaments/${data.privateEventId}`) &&
      response.request().method() === "GET",
  );
  await expect(page.locator(".connection-badge")).toContainText("Connected");
  const own = await snapshot(page.request, data.privateEventId);
  expect(own.ownedRegistrationOnly).toBe(true);
  expect(own.participants).toHaveLength(1);
  expect(own.entries).toHaveLength(2);
  expect(own.permissions).toHaveLength(0);
  const anonymous = await browser.newContext();
  try {
    expect(
      (
        await anonymous.request.get(
          `http://127.0.0.1:3000/t/${data.privateEventId}`,
        )
      ).status(),
    ).toBe(404);
  } finally {
    await anonymous.close();
  }
});
