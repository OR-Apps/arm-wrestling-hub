import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

// A fresh synthetic account exercises the real optional signup/profile flow without touching owner accounts or hosted services.
test("birth date can be skipped, added, changed and cleared privately from My profile", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await page.goto("/sign-up");
  await page
    .getByLabel("Display name", { exact: true })
    .fill("Private date browser fixture");
  const email = `birth-${randomUUID()}@example.invalid`;
  await page.getByLabel("Email address", { exact: true }).fill(email);
  const password = `Synthetic-${randomUUID()}`;
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await expect(
    page.getByLabel("Birth date (optional, private)", { exact: true }),
  ).not.toHaveAttribute("required", "");
  await page
    .getByRole("button", { name: "Create account →", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const own = async () => {
    const r = await page.request.get("/api/v1/profile");
    expect(r.ok()).toBe(true);
    expect(r.headers()["cache-control"]).toContain("no-store");
    return (await r.json()).birthDate;
  };
  expect(await own()).toBe("");
  await page.goto("/profile");
  const field = page.getByLabel("Birth date (optional, private)", {
      exact: true,
    }),
    save = page.getByRole("button", { name: "Save profile", exact: true });
  await field.fill("12319999");
  await save.click();
  await expect(page.locator("form [role='alert']")).toContainText(
    "not in the future",
  );
  expect(await own()).toBe("");
  const edit = async (digits: string, iso: string) => {
    await field.fill(digits);
    await save.click();
    await expect.poll(own).toBe(iso);
  };
  await edit("02292000", "2000-02-29");
  await page.reload();
  await expect(field).toHaveValue("02292000");
  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await field.scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  }
  await page.screenshot({
    path: "../.local/private-birth-date-profile-phone.png",
    fullPage: true,
  });
  await edit("07041990", "1990-07-04");
  await page.reload();
  await expect(field).toHaveValue("07041990");
  const me = await (await page.request.get("/api/v1/me")).json();
  expect(me).not.toHaveProperty("birthDate");
  const legacy = await page.request.post("/api/v1/profile", {
    headers: { Origin: "http://127.0.0.1:3000" },
    data: { displayName: me.displayName },
  });
  expect(legacy.ok()).toBe(true);
  expect(await own()).toBe("1990-07-04");
  const puller = await (await page.request.get("/api/v1/pullers/me")).json(),
    guest = await browser.newContext();
  try {
    const duplicate = await guest.request.post(
      "http://127.0.0.1:3000/api/v1/auth/sign-up",
      {
        headers: { Origin: "http://127.0.0.1:3000" },
        data: {
          email,
          password,
          displayName: "Duplicate must not update",
          birthDate: "1980-01-01",
        },
      },
    );
    expect(duplicate.ok()).toBe(true);
    expect(await own()).toBe("1990-07-04");
    expect(
      (
        await guest.request.get("http://127.0.0.1:3000/api/v1/profile")
      ).status(),
    ).toBe(401);
    const publicCard = await guest.request.get(
      `http://127.0.0.1:3000/api/v1/pullers/${puller.id}`,
    );
    expect(publicCard.ok()).toBe(true);
    const text = await publicCard.text();
    expect(text).not.toContain("1990-07-04");
    expect(text).not.toContain("birth_date");
    expect(text).not.toContain("birthDate");
  } finally {
    await guest.close();
  }
  await edit("", "");
  await page.reload();
  await expect(field).toHaveValue("");
});
