import type { Page } from "@playwright/test";

/** Open a move in the turn panel by name and propose it to the GM. */
export async function propose(page: Page, name = "") {
  const moves = page.locator(".turn-panel .moves");
  await moves
    .locator("[data-propose]", { hasText: name })
    .first()
    .click({ timeout: 12000 });
  await moves.getByRole("button", { name: "Propose this move" }).click();
}

/** Open one of the tabs on a player's game screen and return its panel. */
export async function openTab(page: Page, name: string) {
  const tab = page
    .getByRole("navigation", { name: "Adventure tabs" })
    .locator(`[data-tab="${name}"]`);
  if ((await tab.getAttribute("aria-expanded")) !== "true") await tab.click();
  return page.getByRole("region", { name, exact: true });
}
