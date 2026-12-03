import { test, expect, type Page } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import project from "../../package.json" with { type: "json" };

type Fixture = { users: { email: string; password: string; name: string }[] };
// Only generated local fixtures are used in browser tests; real administrator credentials are never loaded.
async function fixture() {
  return JSON.parse(
    await readFile("../.local/e2e-fixture.json", "utf8"),
  ) as Fixture;
}
async function signIn(page: Page, name: string) {
  const user = (await fixture()).users.find((item) => item.name === name)!;
  await page.goto("/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

// Mailpit stays local; confirmation and recovery links are read in memory and never printed or saved.
async function emailLink(page: Page, email: string, recovery = false) {
  let link = "";
  await expect
    .poll(
      async () => {
        const inbox = await (
          await page.request.get("http://127.0.0.1:54324/api/v1/messages")
        ).json();
        const message = inbox.messages?.find(
          (item: { To?: { Address: string }[]; Subject?: string }) =>
            item.To?.some((to) => to.Address === email) &&
            (!recovery || /reset|recover/i.test(item.Subject || "")),
        );
        if (!message) return false;
        const content = await (
          await page.request.get(
            `http://127.0.0.1:54324/api/v1/message/${message.ID}`,
          )
        ).json();
        link =
          [
            ...String(content.HTML || content.Text).matchAll(
              /https?:\/\/[^\s<>"']+/g,
            ),
          ]
            .map((item) => item[0].replaceAll("&amp;", "&"))
            .find((item) => item.includes("/auth/v1/verify")) || "";
        return Boolean(link);
      },
      { timeout: 15000 },
    )
    .toBe(true);
  await page.goto(link);
}

test("public landing and health start as a real Node service", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Your next match/ }),
  ).toBeVisible();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
  const response = await page.request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect((await response.json()).version).toBe(project.version);
  const ready = await page.request.get("/api/ready");
  expect(ready.ok()).toBe(true);
  expect((await ready.json()).ready).toBe(true);
});

// Each reset targets a new synthetic account. The recipient opens mail in a
// separate browser context with no administrator cookies or PKCE state.
test("administrator direct and emailed password resets work across separate browsers", async ({
  page,
  browser,
}) => {
  const headers = { Origin: "http://127.0.0.1:3000" };
  const email = "reset-" + randomUUID() + "@example.invalid",
    initial = "Initial-" + randomUUID(),
    direct = randomUUID().slice(0, 8),
    final = "Recipient-" + randomUUID();
  const recipient = await browser.newPage();
  try {
    const signup = await recipient.request.post("/api/v1/auth/sign-up", {
      headers,
      data: { email, password: initial, displayName: "Reset test athlete" },
    });
    expect(signup.ok()).toBe(true);
    await signIn(page, "admin");
    await page.goto("/users");
    await page.getByLabel("Search names or emails").fill(email);
    await page.getByRole("button", { name: "Search users" }).click();
    await page
      .getByRole("button", {
        name: "Manage Reset test athlete · " + email,
        exact: true,
      })
      .click();
    const lookup = await page.request.post("/api/v1/users/search", {
      headers,
      data: { search: email, offset: 0 },
    });
    const user = (await lookup.json()).users[0],
      endpoint = "/api/v1/users/" + user.id + "/password-reset";
    const input = {
      method: "email",
      expectedVersion: user.authority_version,
      reason: "Local recovery test",
    };
    expect(
      (
        await recipient.request.post(endpoint, { headers, data: input })
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.post(endpoint, {
          headers: { ...headers, "X-Acting-User": user.id },
          data: input,
        })
      ).status(),
    ).toBe(409);
    const controls = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Password reset", exact: true }),
    });
    expect(
      (
        await page.request.post(endpoint, {
          headers,
          data: { ...input, expectedVersion: user.authority_version + 1 },
        })
      ).status(),
    ).toBe(404);
    await controls.getByLabel("Reset method").selectOption("direct");
    await controls.getByLabel("New password", { exact: true }).fill(direct);
    await controls.getByLabel("Confirm new password").fill(direct);
    await controls.getByLabel("Reason for password reset").fill(input.reason);
    await controls.getByRole("button", { name: "Set new password" }).click();
    await expect(controls.getByRole("status")).toHaveText("New password set.");
    await expect
      .poll(async () => (await recipient.request.get("/api/v1/me")).status())
      .toBe(401);
    await expect(
      controls.getByLabel("New password", { exact: true }),
    ).toHaveValue("");
    const login = (password: string) =>
      recipient.request.post("/api/v1/auth/sign-in", {
        headers,
        data: { email, password },
      });
    expect((await login(initial)).status()).toBe(401);
    expect((await login(direct)).ok()).toBe(true);
    await recipient.request.post("/api/v1/auth/sign-out", {
      headers,
      data: {},
    });
    await controls.getByLabel("Reset method").selectOption("email");
    await controls.getByLabel("Reason for password reset").fill(input.reason);
    await controls.getByRole("button", { name: "Send reset email" }).click();
    await expect(controls.getByRole("status")).toContainText(
      "Reset email requested",
    );
    await emailLink(recipient, email, true);
    await expect(recipient).toHaveURL(/\/reset-password$/);
    await recipient.getByLabel("Password", { exact: true }).fill(final);
    await recipient.getByLabel("Confirm password", { exact: true }).fill(final);
    await recipient.getByRole("button", { name: "Save new password" }).click();
    await expect(recipient).toHaveURL(/\/dashboard$/);
    expect((await login(direct)).status()).toBe(401);
    expect((await login(final)).ok()).toBe(true);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Users & roles" }),
    ).toBeVisible();
  } finally {
    await recipient.close();
  }
});

// Exercise both profile actions with an isolated account and the local recovery inbox.
test("My profile changes and recovers an eight-character password", async ({
  page,
}) => {
  const email = `profile-password-${randomUUID()}@example.invalid`;
  const password = () => randomUUID().slice(0, 8);
  const initial = password(),
    changed = password(),
    recovered = password();
  const headers = { Origin: "http://127.0.0.1:3000" };
  const submit = (path: string, data: object) =>
    page.request.post("/api/v1/" + path, { headers, data });
  expect((await submit("profile/password-recovery", {})).status()).toBe(401);
  expect(
    (
      await submit("auth/sign-up", {
        email,
        password: initial.slice(1),
        displayName: "Password test",
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await submit("auth/sign-up", {
        email,
        password: initial,
        displayName: "Password test",
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/profile");
  await page.getByRole("link", { name: "Change password" }).click();
  const field = page.getByLabel("Password", { exact: true });
  await expect(field).toHaveAttribute("minlength", "8");
  await field.fill(changed);
  await page.getByLabel("Confirm password", { exact: true }).fill(changed);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const login = (value: string) =>
    submit("auth/sign-in", { email, password: value });
  await submit("auth/sign-out", {});
  expect((await login(initial)).status()).toBe(401);
  expect((await login(changed)).ok()).toBe(true);
  await page.goto("/profile");
  expect(
    (
      await submit("profile/password-recovery", {
        email: "other@example.invalid",
      })
    ).status(),
  ).toBe(400);
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Reset link requested" }),
  ).toBeVisible();
  await emailLink(page, email, true);
  await expect(page).toHaveURL(/\/reset-password$/);
  await field.fill(recovered);
  await page.getByLabel("Confirm password", { exact: true }).fill(recovered);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await submit("auth/sign-out", {});
  expect((await login(changed)).status()).toBe(401);
  expect((await login(recovered)).ok()).toBe(true);
});

test("admin login, audited workspace and private server cookies", async ({
  page,
  context,
}) => {
  await signIn(page, "admin");
  const overview = page.getByRole("main");
  // Check the overview actions independently of administrator-configured navigation.
  await expect(
    overview.getByRole("link", { name: /Open tournaments/ }),
  ).toHaveAttribute("href", "/tournaments");
  await expect(
    overview.getByRole("link", { name: /Open promoters/i }),
  ).toHaveCount(0);
  await expect(
    overview.getByText(/your promoters|pending applications/i),
  ).toHaveCount(0);
  await expect(
    overview.getByRole("link", { name: "Complete your profile" }),
  ).toHaveAttribute("href", "/profile");
  await page
    .getByRole("link", { name: "Administration", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Platform administration" }),
  ).toBeVisible();
  const cookies = (await context.cookies()).filter((cookie) =>
    cookie.name.startsWith("sb-"),
  );
  expect(cookies.length).toBeGreaterThan(0);
  expect(
    cookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax"),
  ).toBe(true);
  expect(await page.evaluate(() => document.cookie.includes("sb-"))).toBe(
    false,
  );
  const me = await (await page.request.get("/api/v1/me")).json();
  expect(me.isPlatformAdmin).toBe(true);
  expect(me).not.toHaveProperty("cellNumber");
  expect(me).not.toHaveProperty("email");
  const csrf = await page.request.post("/api/v1/profile", {
    headers: { Origin: "https://foreign.invalid" },
    data: { displayName: "Forged", cellNumber: "+14175550123" },
  });
  expect(csrf.status()).toBe(403);
  await mkdir("../.local", { recursive: true });
  await page.screenshot({
    path: "../.local/foundation-admin.png",
    fullPage: true,
  });
});

test("ordinary athlete cannot enter administration or grant themselves authority", async ({
  page,
}) => {
  await signIn(page, "athlete");
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
  const forged = await page.request.post("/api/v1/profile", {
    headers: { Origin: "http://127.0.0.1:3000" },
    data: {
      displayName: "Athlete",
      cellNumber: "+14175550123",
      isPlatformAdmin: true,
    },
  });
  expect(forged.status()).toBe(400);
  const review = await page.request.post(
    `/api/v1/promoter-applications/${randomUUID()}/review`,
    {
      headers: { Origin: "http://127.0.0.1:3000" },
      data: { approve: true, reason: "Unauthorized user attempt" },
    },
  );
  expect(review.status()).toBe(404);
});

test("signup without phone or confirmation, public profile, approval and recovery work end to end", async ({
  page,
  browser,
}) => {
  const email = `browser-${randomUUID()}@example.invalid`,
    password = `Initial-${randomUUID()}`;
  await page.goto("/sign-up");
  expect(
    await page
      .locator(".social-options")
      .evaluate((node) =>
        Boolean(
          node.compareDocumentPosition(
            document.querySelector(".action-form")!,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
  ).toBe(true);
  await page
    .getByLabel("Display name", { exact: true })
    .fill("Browser athlete");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByLabel("Birth date (optional, private)", { exact: true })
    .fill("07041990");
  await page
    .getByLabel("Nickname / tag name", { exact: true })
    .fill("Signup nickname");
  await page.getByLabel("State / region", { exact: true }).fill("MO");
  await expect(
    page.getByLabel("Puller profile visibility", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Your puller profile is public/)).toBeVisible();
  await expect(
    page.getByLabel("Phone country code", { exact: true }),
  ).toHaveValue("US");
  await expect(page.getByLabel("Profile country", { exact: true })).toHaveValue(
    "US",
  );
  await expect(
    page.getByLabel("Cell phone number (optional)", { exact: true }),
  ).toHaveValue("");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("A different long password");
  await page
    .getByRole("button", { name: "Create account →", exact: true })
    .click();
  await expect(page.locator('form [role="alert"]')).toHaveText(
    "Passwords must match.",
  );
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create account →", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const me = await (await page.request.get("/api/v1/me")).json();
  expect(me.isPlatformAdmin).toBe(false);
  const inbox = await (
    await page.request.get("http://127.0.0.1:54324/api/v1/messages")
  ).json();
  expect(
    inbox.messages?.some((item: { To?: { Address: string }[] }) =>
      item.To?.some((to) => to.Address === email),
    ) ?? false,
  ).toBe(false);
  await page.goto("/profile");
  await expect(
    page.getByLabel("Birth date (optional, private)", { exact: true }),
  ).toHaveValue("07041990");
  await expect(
    page.getByLabel("Nickname / tag name", { exact: true }),
  ).toHaveValue("Signup nickname");
  await expect(
    page.getByLabel("Publish my puller profile", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Cell phone number (optional)", { exact: true }),
  ).toHaveValue("");
  await page
    .getByLabel("Display name", { exact: true })
    .fill("Updated browser athlete");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile saved" }),
  ).toBeVisible();
  await page
    .getByLabel("Cell phone number (optional)", { exact: true })
    .fill("(417) 555-0123");
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/profile") &&
        response.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Save profile", exact: true }).click(),
  ]);
  await page.reload();
  await expect(
    page.getByLabel("Cell phone number (optional)", { exact: true }),
  ).toHaveValue("4175550123");
  // New accounts are public without an opt-in, but neither account contact appears anonymously.
  const puller = await (await page.request.get("/api/v1/pullers/me")).json();
  const publicContext = await browser.newContext();
  try {
    const publicPage = await publicContext.newPage();
    const publicResponse = await publicPage.request.get(
      `/api/v1/pullers/${puller.id}`,
    );
    expect(publicResponse.ok()).toBe(true);
    const publicBody = await publicResponse.text();
    expect(publicBody).not.toContain(email);
    expect(publicBody).not.toContain("4175550123");
    await publicPage.goto(`/pullers/${puller.id}`);
    await expect(
      publicPage.getByText("“Signup nickname”", { exact: true }),
    ).toBeVisible();
    await expect(publicPage.locator("main")).not.toContainText(email);
    await expect(publicPage.locator("main")).not.toContainText("4175550123");
  } finally {
    await publicContext.close();
  }
  const orgName = `Browser promoter ${randomUUID().slice(0, 8)}`;
  await page.goto("/organizations");
  await page.getByLabel("Promoter name", { exact: true }).fill(orgName);
  await page
    .getByLabel("Tell us about your events")
    .fill("Local tournament promoter browser acceptance test.");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.locator("table")).toContainText("pending");
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signIn(adminPage, "admin");
  await adminPage.goto("/admin");
  const application = adminPage.locator("article").filter({ hasText: orgName });
  await application
    .getByLabel("Approval reason")
    .fill("Verified local browser acceptance fixture");
  await application.getByRole("button", { name: "Approve promoter" }).click();
  await expect(
    adminPage.locator("article").filter({ hasText: orgName }),
  ).toHaveCount(0);
  await adminContext.close();
  await page.goto("/organizations");
  await expect(
    page.locator(".card").filter({
      has: page.getByRole("heading", { name: orgName, exact: true }),
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/forgot-password");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Email reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  await emailLink(page, email, true);
  await expect(page).toHaveURL(/\/reset-password$/);
  const changed = `Changed-${randomUUID()}`;
  await page.getByLabel("Password", { exact: true }).fill(changed);
  await page.getByLabel("Confirm password", { exact: true }).fill(changed);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

// Signup must preserve an international private contact and a safe return destination without issuing a verification email.
test("international signup signs in immediately and duplicate signup cannot change its contact", async ({
  page,
  browser,
}) => {
  const email = `browser-phone-${randomUUID()}@example.invalid`,
    password = `Initial-${randomUUID()}`;
  // Different browser ICU labels must not replace the server form or discard entered values during hydration.
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const original = Intl.DisplayNames.prototype.of;
    Intl.DisplayNames.prototype.of = function (code) {
      return code === "HK"
        ? "Browser-specific country label"
        : original.call(this, code);
    };
  });
  await page.goto("/sign-up?next=%2Fprofile");
  await page
    .getByLabel("Display name", { exact: true })
    .fill("Phone signup athlete");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByLabel("Phone country code", { exact: true })
    .selectOption("GB");
  await page
    .getByLabel("Cell phone number (optional)", { exact: true })
    .fill("07700 900123");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  // Assert the command result before waiting for the server-rendered destination on a shared CI runner.
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/auth/sign-up") &&
        response.request().method() === "POST",
    ),
    page.getByRole("button", { name: "Create account →", exact: true }).click(),
  ]);
  expect(created.status()).toBe(200);
  await expect(page).toHaveURL(/\/profile$/, { timeout: 20000 });
  await expect(
    page.getByLabel("Phone country code", { exact: true }),
  ).toHaveValue("GB");
  await expect(
    page.getByLabel("Cell phone number (optional)", { exact: true }),
  ).toHaveValue("7700900123");
  const other = await browser.newContext();
  try {
    const duplicate = await other.request.post(
      "http://127.0.0.1:3000/api/v1/auth/sign-up",
      {
        headers: { Origin: "http://127.0.0.1:3000" },
        data: {
          displayName: "Duplicate attempt",
          email,
          password: `Other-${randomUUID()}`,
          cellNumber: "+14175550123",
        },
      },
    );
    expect(duplicate.status()).toBe(200);
    expect(await duplicate.json()).not.toHaveProperty("redirect");
    expect(
      (await other.cookies()).some(
        (cookie) =>
          cookie.name.startsWith("sb-") &&
          !cookie.name.includes("code-verifier"),
      ),
    ).toBe(false);
  } finally {
    await other.close();
  }
  await page.reload();
  await expect(
    page.getByLabel("Phone country code", { exact: true }),
  ).toHaveValue("GB");
  await expect(
    page.getByLabel("Cell phone number (optional)", { exact: true }),
  ).toHaveValue("7700900123");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in →", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(pageErrors).toEqual([]);
});

// A slow or unavailable script must not expose an active native GET form containing account credentials.
test("signup waits for page readiness and retains a safe native form method", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/sign-up");
    await expect(
      page.getByRole("button", { name: "Create account →", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeDisabled();
    await expect(page.locator("form.action-form")).toHaveAttribute(
      "method",
      "post",
    );
    await expect(
      page.getByLabel("Phone country code", { exact: true }),
    ).toHaveValue("US");
  } finally {
    await context.close();
  }
});

test("mobile forms and navigation fit the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto("/sign-up");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeVisible();
  await page.screenshot({
    path: "../.local/foundation-mobile.png",
    fullPage: true,
  });
});
