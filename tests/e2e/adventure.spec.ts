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
      page.getByRole("button", { name: "Add " + card.name }),
    ).toBeVisible();
  }
  for (const card of story.heroes.slice(0, 3)) await click("Add " + card.name);
  const propose = async (name: string) => {
    await click("Propose · " + name);
    await click("Switch to GM");
    await click("Confirm proposal");
  };
  await propose("Promise to find");
  await click("Climb to the belfry");
  await expect(art).toHaveCount(0);
  await click("Follow the mill road");
  await click("Take the ford");
  await click("Follow the flour");
  await click("Switch to player");
  await propose("Hold down");
  await click("Switch to player");
  await propose("Reach the stopped");
  await click("Climb upstairs");
  await click("Switch to player");
  await propose("Carry the basin");
  await click("Carry the bell home");
  await expect(page.getByText(/startled apprentice/)).toHaveCount(0);
  await click("Hang the bell");
  await expect(page.getByText(/startled apprentice/)).toBeVisible();
  await expect(page.getByText("Rehearsal complete")).toBeVisible();
  await click("Reset adventure");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reset" })
    .click();
  await click("Switch to player");
  await expect(page.getByRole("button", { name: "Add Fighter" })).toBeVisible();
});

test("a hero added by mistake can be removed", async ({ page }) => {
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  const players = page.getByRole("region", { name: "Players" });
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  await expect(players.getByRole("listitem")).toHaveCount(3);
  await click("Remove hero 1");
  await expect(players).toBeFocused();
  await expect(players.getByRole("listitem")).toHaveCount(2);
  await expect(players.getByRole("listitem").first()).toContainText(
    story.heroes[1].name,
  );
  await expect(players.getByRole("status")).toContainText("Add 1 more");
  await expect(page.getByRole("button", { name: /^Propose/ })).toHaveCount(0);
  await click("Add " + story.heroes[0].name);
  await expect(
    page.getByRole("button", { name: /^Propose/ }).first(),
  ).toBeVisible();
});

test("guide follows the party and never exposes future locations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  const modal = page.getByRole("dialog");
  await click("Characters");
  await expect(modal).toHaveAccessibleName("Characters");
  await expect(modal.getByRole("navigation")).toHaveCount(0);
  await expect(modal.getByRole("heading", { name: "Fighter" })).toBeVisible();
  await modal.getByRole("button", { name: "2 · Ranger" }).click();
  await expect(modal.getByText("Armor class 14")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Characters" })).toBeFocused();
  await click("Journey");
  await expect(modal).toHaveAccessibleName("Journey");
  await expect(modal.getByRole("navigation")).toHaveCount(0);
  await expect(modal.getByText(/Festival green/)).toHaveCount(0);
  await click("Close");
  await expect(page.getByRole("button", { name: "Journey" })).toBeFocused();
  await click("Propose · Promise");
  await expect(page.locator("[data-pending]")).toContainText(
    "Awaiting confirmation",
  );
  await expect(page.locator("[data-party]")).toBeHidden();
  await expect(page.locator("[data-exit]")).toHaveCount(0);
  await expect(page.getByText(/Climb to the belfry/)).toHaveCount(0);
  const change = page.getByRole("button", { name: "Change adventure" });
  await expect(change).toHaveCount(0);
  await click("Switch to GM");
  await expect(change).toBeVisible();
  await click("Confirm proposal");
  await click("Climb to the belfry");
  await expect(
    page.getByRole("navigation", { name: "Adventure tools" }),
  ).toHaveCSS("position", "static");
  await expect(page.getByText(/Study the footprints/)).toBeVisible();
  await click("Switch to player");
  await expect(page.getByText(/GM only/)).toHaveCount(0);
  await click("Journey");
  await expect(modal.getByRole("img")).toHaveAccessibleName(
    "Visited route ending at Bell tower",
  );
  await expect(modal.getByRole("listitem")).toHaveCount(2);
  await click("Close");
  await click("Action trail");
  await expect(modal).toHaveAccessibleName("Action trail");
  await expect(modal.getByRole("navigation")).toHaveCount(0);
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
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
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
  await click("Switch to GM");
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
  await click("Switch to player");
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(reply);
  expect(await page.content()).not.toContain(point.truth);
});

test("the GM reveals a secret map glyph while the party keeps its proposal", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: story.title }).click();
  for (const hero of story.heroes.slice(0, 3))
    await page.getByRole("button", { name: "Add " + hero.name }).click();
  await click("Expand scene map");
  const guide = page.getByRole("dialog");
  await expect(guide).toHaveAccessibleName("Scene map");
  await expect(guide.getByRole("navigation")).toHaveCount(0);
  const inspector = guide.getByLabel("Inspect object");
  await expect(inspector).not.toContainText("Hidden chest");
  await expect(guide.getByText("Reset positions")).toHaveCount(0);
  const grid = guide.getByRole("application");
  const target = await grid
    .locator(".map-target")
    .filter({ hasText: "Fiddler" })
    .boundingBox();
  const bounds = await grid.boundingBox();
  await expect(guide.getByRole("button", { name: "Move my hero" })).toHaveCount(
    0,
  );
  const top = bounds!.y;
  await grid.click({
    position: {
      x: target!.x - bounds!.x + target!.width / 2,
      y: target!.y - bounds!.y + target!.height / 2,
    },
  });
  await expect(guide.locator(".play-sidebar .inspector")).toContainText(
    "Fiddler",
  );
  await page.route(
    "**/api/rehearsal",
    async (route) => {
      // Inspect the UI while the server response is still pending.
      await expect(page.locator("[data-switch]")).toBeEnabled();
      await expect(guide.getByRole("button", { name: "Close" })).toBeEnabled();
      await route.continue();
    },
    { times: 1 },
  );
  await grid.click({
    position: {
      x: target!.x - bounds!.x - target!.width / 2,
      y: target!.y - bounds!.y + target!.height / 2,
    },
  });
  await expect(grid.locator(".walking-hero").first()).toHaveCSS(
    "transition-property",
    "transform",
  );
  await expect(guide.locator(".explore")).toContainText("Fiddler · I6");
  await expect(guide.locator(".explore")).toContainText("rosin dust");
  expect((await grid.boundingBox())!.y).toBe(top);
  await expect(guide.locator(".explore")).not.toContainText("Hidden chest");
  await click("Close");
  await page.getByRole("button", { name: /Propose · Promise/ }).click();
  await click("Switch to GM");
  await click("Scene map");
  await expect(guide).toHaveAccessibleName("Scene map");
  await expect(guide.getByRole("navigation")).toHaveCount(0);
  const chest = story.scenes[0].sceneMap.pieces.find((p) => p.hidden)!;
  await inspector.selectOption(chest.id);
  await click("Reveal");
  await expect(guide.getByRole("button", { name: "Conceal" })).toBeVisible();
  await click("Close");
  await click("Switch to player");
  await click("Expand scene map");
  await expect(inspector).toContainText("Hidden chest");
  await expect(guide.getByRole("button", { name: "Conceal" })).toHaveCount(0);
});

test("the GM can preview a move, zoom and temporarily pan the scene map", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: story.title }).click();
  for (const hero of story.heroes.slice(0, 3))
    await page.getByRole("button", { name: "Add " + hero.name }).click();
  await page.getByRole("button", { name: "Switch to GM" }).click();
  await expect(
    page.getByRole("button", { name: "Switch to player" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Scene map", exact: true }).click();
  const guide = page.getByRole("dialog");
  const grid = guide.getByRole("application");
  const piece = grid.locator(".map-target").filter({ hasText: "Fiddler" });
  await piece.hover();
  const hint = guide.getByRole("tooltip");
  await expect(hint).toContainText("rosin dust");
  await expect(hint).toContainText("I6");
  await expect(hint).not.toContainText("Villager");
  const rect = (await piece.boundingBox())!;
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  await page.mouse.down();
  await page.mouse.move(x + rect.width * 2, y, { steps: 4 });
  await expect(hint).toBeHidden();
  await expect(guide.locator(".map-drop")).toHaveText("Fiddler · K6");
  await expect(guide.getByLabel("Inspect object")).toContainText(
    "Fiddler · I6",
  );
  await page.mouse.up();
  await expect(guide.getByLabel("Inspect object")).toContainText(
    "Fiddler · K6",
  );
  await expect(guide.locator(".map-drop")).toHaveCount(0);

  const anchor = { clientX: Math.round(x), clientY: Math.round(y) };
  await grid.dispatchEvent("wheel", { ...anchor, ctrlKey: true, deltaY: -100 });
  await expect(guide.getByRole("button", { name: "Fit map" })).toHaveText(
    "125%",
  );
  const viewport = guide.locator(".atlas-scroll");
  const left = await viewport.evaluate((box) => box.scrollLeft);
  expect(left).toBeGreaterThan(0);
  await grid.focus();
  await page.mouse.move(x, y);
  await page.keyboard.down("Space");
  await expect(grid).toHaveCSS("cursor", "grab");
  await page.mouse.down();
  await page.mouse.move(x - 40, y);
  await page.mouse.up();
  await page.keyboard.up("Space");
  await expect
    .poll(() => viewport.evaluate((box) => box.scrollLeft))
    .toBeGreaterThan(left);
  await expect(grid).toHaveCSS("cursor", "default");
  await grid.dispatchEvent("wheel", { ...anchor, metaKey: true, deltaY: 100 });
  await expect(guide.getByRole("button", { name: "Fit map" })).toHaveText(
    "100%",
  );
});
