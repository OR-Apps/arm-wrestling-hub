import type { Page } from "@playwright/test";

// Shared navigation follows the actual staged setup and visible controls; helpers never point fixtures at a hosted service.
export async function finishEmptyDraft(page: Page) {
  await page
    .getByRole("button", { name: "Continue to divisions", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Select no preset classes", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue to schedule & review", exact: true })
    .click();
}
export async function selectBracketClass(
  page: Page,
  division: { name: string; arm: "Left" | "Right" },
) {
  await page
    .getByRole("group", { name: "Arm", exact: true })
    .getByRole("button", { name: division.arm, exact: true })
    .click();
  await page
    .getByRole("group", { name: "Division", exact: true })
    .getByRole("button", { name: "All", exact: true })
    .click();
  await page
    .getByRole("group", { name: "Weight", exact: true })
    .getByRole("button", { name: "All", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: `View ${division.name} · ${division.arm}`,
      exact: true,
    })
    .click();
}
