import { test, expect } from "@playwright/test";
import { openTab, propose } from "../moves";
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
  for (const card of story.heroes) {
    await expect(
      page.getByRole("button", { name: "Add " + card.name }),
    ).toBeVisible();
  }
  for (const card of story.heroes.slice(0, 3)) await click("Add " + card.name);
  const confirm = async (name: string) => {
    await propose(page, name);
    await page.getByRole("tab", { name: "GM view" }).click();
    await click("Confirm proposal");
  };
  await confirm("Promise to find");
  await click("Climb to the belfry");
  await expect(art).toHaveCount(0);
  await click("Follow the mill road");
  await click("Take the ford");
  await click("Follow the flour");
  await page.getByRole("tab", { name: "Player view" }).click();
  await confirm("Hold down");
  await page.getByRole("tab", { name: "Player view" }).click();
  await confirm("Reach the stopped");
  await click("Climb upstairs");
  await page.getByRole("tab", { name: "Player view" }).click();
  await confirm("Carry the basin");
  await click("Carry the bell home");
  await expect(page.getByText(/startled apprentice/)).toHaveCount(0);
  await click("Hang the bell");
  await expect(page.getByText("Rehearsal complete")).toBeVisible();
  await expect(page.getByText(/startled apprentice/)).toHaveCount(0);
  await page.getByRole("tab", { name: "Player view" }).click();
  await expect(page.getByText(/startled apprentice/)).toBeVisible();
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Reset adventure");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Reset" })
    .click();
  await page.getByRole("tab", { name: "Player view" }).click();
  await expect(page.getByRole("button", { name: "Add Fighter" })).toBeVisible();
});

test("a hero added by mistake can be removed", async ({ page }) => {
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  const players = page.getByRole("region", { name: "Players" });
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  await openTab(page, "Party");
  await expect(players.getByRole("listitem")).toHaveCount(3);
  await click("Remove hero 1");
  await expect(players).toBeFocused();
  await expect(players.getByRole("listitem")).toHaveCount(2);
  await expect(players.getByRole("listitem").first()).toContainText(
    story.heroes[1].name,
  );
  await expect(players.getByRole("status")).toContainText("Add 1 more");
  await expect(page.locator("[data-propose]")).toHaveCount(0);
  await click("Add " + story.heroes[0].name);
  await expect(page.locator("[data-propose]").first()).toBeVisible();
});

test("guide follows the party and never exposes future locations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  const hero = await openTab(page, "Hero");
  await expect(hero.getByRole("heading", { name: "Fighter" })).toBeVisible();
  await hero.getByRole("button", { name: "2 · Ranger" }).click();
  await expect(hero.getByText("Armor class 14")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hero).toHaveCount(0);
  await expect(page.locator('[data-tab="Hero"]')).toBeFocused();
  const journey = await openTab(page, "Journey");
  await expect(journey.getByText(/Festival green/)).toHaveCount(0);
  await click("Close Journey");
  await expect(page.locator('[data-tab="Journey"]')).toBeFocused();
  await propose(page, "Promise");
  await expect(page.locator("[data-pending]")).toContainText(
    "Awaiting confirmation",
  );
  await expect(page.locator("[data-party]")).toBeHidden();
  await expect(page.locator("[data-exit]")).toHaveCount(0);
  await expect(page.getByText(/Climb to the belfry/)).toHaveCount(0);
  const change = page.getByRole("button", { name: "Change adventure" });
  await expect(change).toHaveCount(0);
  await page.getByRole("tab", { name: "GM view" }).click();
  await expect(change).toBeVisible();
  await click("Confirm proposal");
  await click("Climb to the belfry");
  await expect(
    page.getByRole("navigation", { name: "Adventure tools" }),
  ).toHaveCSS("position", "static");
  await expect(page.getByText(/Study the footprints/)).toBeVisible();
  await page.getByRole("tab", { name: "Player view" }).click();
  await expect(page.getByText(/GM only/)).toHaveCount(0);
  await openTab(page, "Journey");
  await expect(journey.getByRole("img")).toHaveAccessibleName(
    "Visited route ending at Bell tower",
  );
  await expect(journey.getByRole("listitem")).toHaveCount(2);
  const log = await openTab(page, "Log");
  await expect(log.getByText(/Arrived at Bell tower/)).toBeVisible();
  await expect(log.getByText(/fiddler gives you/)).toBeVisible();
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
  await propose(page, "Ask");
  const guest = await (await response).text();
  expect(guest).not.toContain(point.truth);
  expect(guest).not.toContain(reply);
  await page.getByRole("tab", { name: "GM view" }).click();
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
  // Two or more responses start collapsed; one on its own is open.
  for (const list of await guide.locator(".clue-moves").all()) {
    const rows = list.locator("details");
    const only = (await list.locator(":scope > :not(small)").count()) === 1;
    for (const row of await rows.all())
      expect(await row.evaluate((node) => node.hasAttribute("open"))).toBe(
        only,
      );
  }
  await click("Confirm proposal");
  await expect(guide.getByText("Direction revealed")).toBeVisible();
  await page.getByRole("tab", { name: "Player view" }).click();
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
  const explore = page.getByRole("region", { name: "Explore the scene" });
  await expect(explore.getByRole("application")).toBeVisible();
  await expect(explore.locator(".map-options")).toHaveCount(0);
  await click("Close Story");
  const board = explore.locator(".atlas-scroll");
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await expect
      .poll(() =>
        board.evaluate((el) =>
          Math.max(
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
          ),
        ),
      )
      .toBeLessThanOrEqual(1);
  }
  await explore.locator(".map-target").filter({ hasText: "Fiddler" }).click();
  await expect(explore.getByLabel("Inspect object")).toHaveCount(0);
  await expect(explore.locator(".inspector").first()).toContainText(
    "Move beside this object",
  );
  await expect(explore).not.toContainText("rosin dust");
  const expand = explore.getByRole("button", { name: "Open full map" });
  await expand.click();
  await page.keyboard.press("Escape");
  await expect(expand).toBeFocused();
  await click("Open full map");
  const guide = page.getByRole("dialog");
  await expect(guide).toHaveAccessibleName("Scene map");
  await expect(guide.getByRole("navigation")).toHaveCount(0);
  const inspector = guide.getByLabel("Inspect object");
  await expect(inspector).toHaveCount(0);
  await expect(guide.getByRole("application")).not.toContainText(
    "Hidden chest",
  );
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
      await expect(page.getByRole("tab", { name: "GM view" })).toBeEnabled();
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
  const walker = grid.locator('[data-walker="hero0"]');
  await expect
    .poll(() =>
      walker.evaluateAll(
        (layers) =>
          layers.filter((layer) => layer.getAnimations().length).length,
      ),
    )
    .toBe(2);
  const readSteps = () =>
    walker.first().evaluate((el) =>
      (el.getAnimations()[0].effect as KeyframeEffect)
        .getKeyframes()
        .map((frame) => {
          const matrix = new DOMMatrix(String(frame.transform));
          return [matrix.e, matrix.f];
        }),
    );
  const steps = await readSteps();
  expect(steps.length).toBeGreaterThan(2);
  for (let i = 1; i < steps.length; i++) {
    expect(
      Math.abs(steps[i][0] - steps[i - 1][0]) +
        Math.abs(steps[i][1] - steps[i - 1][1]),
    ).toBe(16);
  }
  await expect(guide.locator(".explore")).toContainText("Fiddler · I6");
  await expect(guide.locator(".explore")).toContainText("rosin dust");
  expect((await grid.boundingBox())!.y).toBe(top);
  await expect(guide.locator(".explore")).not.toContainText("Hidden chest");
  // Cross to the far side of the Fiddler. A direct walk would cross I6.
  const beside = (offset: number) =>
    grid.click({
      position: {
        x: target!.x - bounds!.x + target!.width * offset,
        y: target!.y - bounds!.y + target!.height / 2,
      },
    });
  await beside(1.5);
  await expect(guide.locator(".hero-position")).toContainText("J6");
  const detour = (await readSteps()).slice(-5);
  expect(detour).toHaveLength(5);
  expect(detour[0]).toEqual([7 * 16, 5 * 16]);
  expect(detour[4]).toEqual([9 * 16, 5 * 16]);
  expect(detour).not.toContainEqual([8 * 16, 5 * 16]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await beside(-0.5);
  await expect(guide.locator(".hero-position")).toContainText("H6");
  expect(await walker.first().evaluate((el) => el.getAnimations().length)).toBe(
    0,
  );
  await click("Close");
  await propose(page, "Promise");
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Scene map");
  await expect(guide).toHaveAccessibleName("Scene map");
  await expect(guide.getByRole("navigation")).toHaveCount(0);
  const chest = story.scenes[0].sceneMap.pieces.find((p) => p.hidden)!;
  await inspector.selectOption(chest.id);
  await click("Reveal");
  await expect(guide.getByRole("button", { name: "Conceal" })).toBeVisible();
  await click("Close");
  await page.getByRole("tab", { name: "Player view" }).click();
  await click("Open full map");
  await expect(inspector).toHaveCount(0);
  await expect(guide.getByRole("application")).toContainText("Hidden chest");
  await expect(guide.getByRole("button", { name: "Conceal" })).toHaveCount(0);
});

test("the GM can preview a move, zoom and temporarily pan the scene map", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: story.title }).click();
  for (const hero of story.heroes.slice(0, 3))
    await page.getByRole("button", { name: "Add " + hero.name }).click();
  await page.getByRole("tab", { name: "GM view" }).click();
  await expect(page.getByRole("tab", { name: "Player view" })).toBeVisible();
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

test("the story opens in each scene and the next step stays on screen", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  const panel = page.getByRole("region", { name: "Story", exact: true });
  const tab = page.locator('[data-tab="Story"]');
  const next = page.getByRole("heading", { name: /^Your turn/ });
  const map = page.getByRole("region", { name: "Explore the scene" });
  // Beside the map on a wide screen, over it on a phone.
  const overlap = async () => {
    const [a, b] = [await panel.boundingBox(), await map.boundingBox()];
    return b!.x < a!.x + a!.width;
  };
  await expect(panel).toBeVisible();
  expect(await overlap()).toBe(false);
  await page.setViewportSize({ width: 390, height: 740 });
  expect(await overlap()).toBe(true);
  for (const name of ["Story", "Hero", "Party", "Items", "Journey", "Log"]) {
    await openTab(page, name);
    await expect(next).toBeInViewport({ ratio: 1 });
  }
  await tab.click();
  await tab.click();
  await expect(panel).toHaveCount(0);
  await propose(page, "Promise to find");
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Confirm proposal");
  await page.getByRole("tab", { name: "Player view" }).click();
  // The same scene leaves the story closed and shows the result once.
  await expect(panel).toHaveCount(0);
  const result = page.getByRole("status");
  await expect(result).toContainText("The fiddler gives you until");
  await click("Dismiss result");
  await expect(result).toHaveCount(0);
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Climb to the belfry");
  await page.getByRole("tab", { name: "Player view" }).click();
  await expect(panel).toBeVisible();
});

test("the map stays in view during a battle", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name }).click();
  await click(story.title);
  for (const hero of story.heroes.slice(0, 3)) await click("Add " + hero.name);
  await propose(page, "Promise to find");
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Confirm proposal");
  for (const exit of [
    "Climb to the belfry",
    "Follow the mill road",
    "Take the ford",
    "Follow the flour",
  ])
    await click(exit);
  await page.getByRole("tab", { name: "Player view" }).click();
  await propose(page, "Challenge the patrol");
  await page.getByRole("tab", { name: "GM view" }).click();
  await click("Confirm proposal");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: "Player view" }).click();
  const map = page
    .getByRole("region", { name: "Explore the scene" })
    .getByRole("application");
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(map).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("list", { name: "Battle areas" }),
    ).toBeVisible();
    await expect(page.getByText(/^Round 1/)).toBeInViewport({ ratio: 1 });
  }
});
