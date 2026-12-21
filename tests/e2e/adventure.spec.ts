import { test, expect } from "@playwright/test";
import story from "../../campaigns/bellbringers.json";

test("a party takes the ford, solves the mill and rings the bell", async ({
  page,
}) => {
  test.setTimeout(75000);
  const script = page.waitForResponse(
    (r) =>
      r.request().resourceType() === "script" &&
      r.url().includes("/_next/static/chunks/"),
  );
  await page.goto("/");
  expect((await script).headers()["cache-control"]).toContain("no-store");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const card of story.heroes) {
    await expect(
      page.getByRole("button", { name: card.name + " ·" }),
    ).toBeVisible();
  }
  for (const card of story.heroes.slice(0, 3)) await click(card.name + " ·");
  const propose = async (name: string) => {
    await click("Propose · " + name);
    await click("Switch to DM");
    await click("Confirm proposal");
  };
  await propose("Promise to find");
  await click("Climb to the belfry");
  await click("Follow the mill road");
  await click("Take the ford");
  await click("Follow the flour");
  await click("Switch to guest");
  await propose("Hold down");
  await click("Switch to guest");
  await propose("Reach the stopped");
  await click("Climb upstairs");
  await click("Switch to guest");
  await propose("Carry the basin");
  await click("Carry the bell home");
  await expect(page.getByText(/startled apprentice/)).toHaveCount(0);
  await click("Hang the bell");
  await expect(page.getByText(/startled apprentice/)).toBeVisible();
  await expect(page.getByText("Rehearsal complete")).toBeVisible();
  await click("Reset adventure");
  await click("Switch to guest");
  await expect(page.getByRole("button", { name: "Fighter ·" })).toBeVisible();
});

test("guide follows the party and never exposes future locations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click(hero.name + " ·");
  const modal = page.getByRole("dialog");
  await click("Characters");
  await expect(modal.getByRole("heading", { name: "Fighter" })).toBeVisible();
  await modal.getByRole("button", { name: "2 · Ranger" }).click();
  await expect(modal.getByText("Armor class 14")).toBeVisible();
  await modal.getByRole("button", { name: "Map" }).click();
  await expect(modal.getByText(/Festival green/)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Characters" })).toBeFocused();
  await click("Propose · Promise");
  await click("Switch to DM");
  await click("Confirm proposal");
  await click("Climb to the belfry");
  await page.getByText(/Available moves and stakes/).click();
  await expect(page.getByText(/Study the footprints/)).toBeVisible();
  await click("Switch to guest");
  await expect(page.getByText(/DM only/)).toHaveCount(0);
  await click("Map");
  await expect(modal.getByRole("img")).toHaveAccessibleName(
    "Visited route ending at Bell tower",
  );
  await expect(modal.getByRole("listitem")).toHaveCount(2);
  await modal.getByRole("button", { name: "Action trail" }).click();
  await expect(modal.getByText(/Arrived at Bell tower/)).toBeVisible();
  await expect(modal.getByText(/fiddler gives you/)).toBeVisible();
  await click("Close");
});
