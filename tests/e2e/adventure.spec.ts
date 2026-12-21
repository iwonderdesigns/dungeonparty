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
  const art = page.getByRole("img", { name: /grooves in spilled flour/ });
  await expect(art).toBeVisible();
  await expect
    .poll(() => art.evaluate((node) => (node as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator(".landscape")).toBeHidden();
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
  await expect(art).toHaveCount(0);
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
  await expect(
    page.getByRole("navigation", { name: "Adventure tools" }),
  ).toHaveCSS("position", "static");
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

test("the DM can inspect clues while deciding the innkeeper proposal", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click(hero.name + " ·");
  await expect(page.getByText(/Two long tracks/)).toBeVisible();
  const point = story.scenes[0].dm.discoveries[0];
  const ask = story.scenes[0].actions[0];
  if (!("successText" in ask) || !ask.successText)
    throw Error("Expected innkeeper dialogue");
  const reply = ask.successText;
  const response = page.waitForResponse((r) =>
    r.url().endsWith("/api/rehearsal"),
  );
  await click("Propose · Ask");
  const guest = await (await response).text();
  expect(guest).not.toContain(point.truth);
  expect(guest).not.toContain(reply);
  await click("Switch to DM");
  const guide = page.getByRole("complementary", {
    name: "Private scene guide",
  });
  const tools = page.getByRole("navigation", { name: "Adventure tools" });
  await expect(tools).toHaveCSS("position", "fixed");
  await expect(guide.getByText(point.truth)).toBeVisible();
  await expect(tools).toBeInViewport({ ratio: 1 });
  await expect(
    guide.locator(".discovery").filter({ hasText: "Tracks in the flour" }),
  ).toContainText(ask.label);
  await expect(guide.getByText(reply)).toBeVisible();
  await guide.getByText("The silent tower", { exact: true }).click();
  await expect(
    guide.getByText(story.scenes[0].dm.discoveries[1].cue),
  ).toBeVisible();
  const tower = guide
    .locator(".discovery")
    .filter({ hasText: "The silent tower" });
  await expect(
    tower.getByText("Promise to find the festival bell"),
  ).toBeVisible();
  await expect(tower).not.toContainText(ask.label);
  await click("Confirm proposal");
  await expect(guide.getByText("Direction revealed")).toBeVisible();
  await click("Switch to guest");
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(reply);
  expect(await page.content()).not.toContain(point.truth);
});
