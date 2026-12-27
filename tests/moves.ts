import type { Page } from "@playwright/test";

/** Open a move in the turn panel by name and propose it to the GM. */
export async function propose(page: Page, name = "") {
  const move = page
    .locator(".turn-panel .moves > details")
    .filter({ has: page.locator("summary", { hasText: name }) })
    .first();
  await move.waitFor({ timeout: 12000 });
  // A single move starts open.
  if (!(await move.evaluate((node) => node.hasAttribute("open"))))
    await move.locator("summary").click();
  await move.getByRole("button", { name: "Propose this move" }).click();
}
