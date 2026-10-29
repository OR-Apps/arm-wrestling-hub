import { test, expect, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

// Compare actual edge pixels: a repeated gradient previously painted the violet endpoint at the cyan edge and vice versa.
async function expectContinuousButtonEdges(page: Page) {
  const button = page.getByRole("link", {
    name: "All public tournaments",
    exact: true,
  });
  const read = async () => {
    const { data, info } = await sharp(await button.screenshot())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x: number) => [
      ...data.subarray(
        (Math.floor(info.height / 2) * info.width + x) * 4,
        (Math.floor(info.height / 2) * info.width + x) * 4 + 3,
      ),
    ];
    const delta = (a: number[], b: number[]) =>
      Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    return {
      left: delta(pixel(0), pixel(1)),
      right: delta(pixel(info.width - 1), pixel(info.width - 2)),
    };
  };
  for (const state of ["rest", "hover"]) {
    if (state === "hover") await button.hover();
    else await page.mouse.move(0, 0);
    const edges = await read();
    expect(edges.left).toBeLessThan(12);
    expect(edges.right).toBeLessThan(12);
  }
}

// Check real text/background contrast and font delivery, rather than requiring particular decorative colors.
async function contrast(page: Page) {
  return page.evaluate(() => {
    const rgb = (value: string) =>
      (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const luminance = (channels: number[]) =>
      channels
        .map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        })
        .reduce(
          (sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i],
          0,
        );
    const ratio = (a: number[], b: number[]) => {
      const first = luminance(a),
        second = luminance(b);
      return (
        (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
      );
    };
    const button = document.querySelector<HTMLElement>(".button.primary")!;
    const style = getComputedStyle(button),
      body = getComputedStyle(document.body);
    const colors = [...style.backgroundImage.matchAll(/rgb\([^)]+\)/g)].map(
      (match) => rgb(match[0]),
    );
    const muted = document.querySelector<HTMLElement>(
      "main .muted, main small",
    )!;
    return {
      body: ratio(rgb(body.color), rgb(body.backgroundColor)),
      muted: ratio(
        rgb(getComputedStyle(muted).color),
        rgb(body.backgroundColor),
      ),
      actionMinimum: Math.min(
        ...colors.map((color) => ratio(rgb(style.color), color)),
      ),
      fontReady: document.fonts.status === "loaded",
    };
  });
}

// Follow navigation as an anonymous visitor so visual polish cannot hide destinations or require an account.
test("shared theme stays readable, local-font-only and navigable on desktop and phones", async ({
  page,
}) => {
  test.setTimeout(90000);
  const fonts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font") fonts.push(request.url());
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const dark = await contrast(page);
  expect(dark.body).toBeGreaterThanOrEqual(4.5);
  expect(dark.muted).toBeGreaterThanOrEqual(4.5);
  expect(dark.actionMinimum).toBeGreaterThanOrEqual(4.5);
  expect(dark.fontReady).toBe(true);
  expect(fonts.length).toBeGreaterThan(0);
  expect(
    fonts.every((url) => new URL(url).origin === new URL(page.url()).origin),
  ).toBe(true);
  const desktop = page.getByRole("navigation", {
    name: "Main navigation",
    exact: true,
  });
  await expect(
    desktop.getByRole("link", { name: "Welcome", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await desktop.getByRole("link", { name: "Tournaments", exact: true }).click();
  await expect(page).toHaveURL(/\/tournaments$/);
  await expectContinuousButtonEdges(page);
  await expect(
    desktop.getByRole("link", { name: "Tournaments", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page
    .getByRole("button", {
      name: "Toggle light or dark appearance",
      exact: true,
    })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expectContinuousButtonEdges(page);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.goto("/");
  const light = await contrast(page);
  expect(light.body).toBeGreaterThanOrEqual(4.5);
  expect(light.muted).toBeGreaterThanOrEqual(4.5);
  expect(light.actionMinimum).toBeGreaterThanOrEqual(4.5);
  await page
    .getByRole("button", {
      name: "Toggle light or dark appearance",
      exact: true,
    })
    .click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mkdir("../.local", { recursive: true });
  for (const width of [430, 320]) {
    await page.setViewportSize({ width, height: 932 });
    const mobile = page.getByRole("navigation", {
      name: "Mobile navigation",
      exact: true,
    });
    await mobile.getByRole("link", { name: "Roadmap", exact: true }).click();
    await expect(page).toHaveURL(/\/roadmap$/);
    await expect(
      mobile.getByRole("link", { name: "Roadmap", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await mobile
      .getByRole("link", { name: "Create account", exact: true })
      .click();
    await expect(page).toHaveURL(/\/sign-up$/);
    await page.reload();
    await expect(
      mobile.getByRole("link", { name: "Create account", exact: true }),
    ).toBeInViewport();
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `../.local/theme-signup-${width}.png`,
      fullPage: true,
    });
  }
  await writeFile(
    "../docs/evidence/theme-accessibility-results.json",
    JSON.stringify(
      {
        dark,
        light,
        fontRequestsFirstParty: true,
        mobileWidths: [430, 320],
        navigationPassed: true,
        reducedMotion: true,
        localOnly: true,
      },
      null,
      2,
    ) + "\n",
  );
});
