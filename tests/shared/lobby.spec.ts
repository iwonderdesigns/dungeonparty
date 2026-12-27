import { test, expect, type Page } from "@playwright/test";
import { propose } from "../moves";

async function host(page: Page) {
  await page.getByRole("tab", { name: "Host" }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Create room" }).click();
}

test("shared practice joins from a link and starts across four profiles", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  const pages = await Promise.all(
    Array.from({ length: 4 }, () => browser.newPage()),
  );
  const [dm, ...guests] = pages;
  try {
    await dm.bringToFront();
    await dm.goto("/");
    await host(dm);
    const panel = dm.getByRole("complementary", {
      name: "Room invitation",
    });
    await expect(dm.locator(".room-sidebar")).toHaveCSS("position", "fixed");
    await expect(dm.getByText("1 more player needs to join.")).toBeVisible();
    await dm.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const invite = await dm.getByTestId("invite").innerText();
    await dm.getByRole("button", { name: "Copy invite link" }).click();
    await expect(panel.getByRole("status")).toHaveText("Link copied");
    expect(
      (await dm.evaluate(() => navigator.clipboard.readText())) ===
        baseURL + "/#join=" + invite,
    ).toBe(true);
    await dm.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(panel).toBeInViewport({ ratio: 1 });
    await dm.setViewportSize({ width: 375, height: 720 });
    await expect(dm.locator(".room-sidebar")).toHaveCSS("position", "static");
    expect(
      await dm.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await dm.setViewportSize({ width: 1280, height: 720 });
    for (const guest of guests) {
      await guest.goto(baseURL + "/#join=" + invite);
      await expect(guest.getByText("You’re invited")).toBeVisible();
      expect(new URL(guest.url()).hash).toBe("");
      await guest.getByText("Join room").click();
      await guest.getByRole("button", { name: "Randomize" }).click();
      await expect(
        guest.getByRole("dialog", { name: "Meet your hero" }),
      ).toBeVisible();
      await expect(guest.getByText(/Prepare the opening/)).toHaveCount(0);
    }
    const start = dm.getByRole("button", { name: /Start adventure/ });
    await expect(start).toBeDisabled();
    await guests[0].getByRole("button", { name: /Ready up/ }).click();
    await expect(
      dm.getByText("2 of 3 players still need to ready up."),
    ).toBeVisible();
    await Promise.all(
      guests
        .slice(1)
        .map((page) => page.getByRole("button", { name: /Ready up/ }).click()),
    );
    await expect(start).toBeEnabled({ timeout: 12000 });
    const character = guests[0].getByRole("complementary", {
      name: "Your character",
    });
    await expect(character.getByText("Save private return code")).toBeVisible();
    await expect(guests[0].locator(".room-sidebar")).toHaveCSS(
      "position",
      "fixed",
    );
    const refresh = guests[0].getByRole("button", { name: "Refresh room" });
    await expect(refresh.locator("svg")).toBeVisible();
    await refresh.click();
    const scene = await guests[0].locator("main > section").boundingBox();
    const rail = await character.boundingBox();
    expect(scene!.x).toBeLessThan(30);
    expect(scene!.width).toBeGreaterThan(780);
    expect(rail!.x - scene!.x - scene!.width).toBeCloseTo(20, 0);
    await character.getByRole("button", { name: "Change hero" }).click();
    await expect(guests[0].getByLabel("Hero name")).not.toHaveValue("");
    await guests[0].getByRole("button", { name: "Randomize" }).click();
    await expect(start).toBeDisabled();
    await guests[0].getByRole("button", { name: /Ready up/ }).click();
    await start.click();
    await expect(panel).toHaveCount(0);
    const dmSidebar = dm.locator(".room-sidebar");
    const goal = dmSidebar.getByRole("region", { name: "Current Goal" });
    await expect(goal).toContainText("Waiting for a player proposal.");
    await expect(
      dm.locator("[data-table] [data-turn], [data-table] [data-party]"),
    ).toHaveCount(0);
    for (const name of [
      "Current Goal",
      "Party Location",
      "Journey Map",
      "Party Actions",
    ])
      await expect(dmSidebar.getByRole("region", { name })).toBeVisible();
    await expect(
      dmSidebar.getByRole("button", { name: "Scene map" }),
    ).toBeVisible();
    await expect(dmSidebar.getByText("My Character")).toHaveCount(0);
    const pause = dmSidebar.getByRole("button", { name: "Pause game" });
    await expect(pause.locator("svg")).toBeVisible();
    await expect(pause).toHaveText("");
    await pause.hover();
    const hint = dmSidebar.getByRole("tooltip");
    await expect(hint).toContainText("Pause play for everyone");
    await dm.keyboard.press("Escape");
    await expect(hint).toBeHidden();
    await expect(pause).toBeEnabled();
    await expect(dmSidebar.getByText("Save private return code")).toBeVisible();
    await expect(
      dmSidebar.getByRole("navigation", { name: "Adventure tools" }),
    ).toBeVisible();
    await expect
      .poll(
        async () => (await dm.locator("main > section").boundingBox())?.width,
      )
      .toBe(scene!.width);
    for (const page of pages) {
      await expect(page.getByText(/Current goal/i)).toBeVisible({
        timeout: 12000,
      });
      await expect(page.getByRole("tab", { name: "GM view" })).toHaveCount(
        page === dm ? 1 : 0,
      );
    }
    for (const page of pages) {
      await expect(
        page
          .getByRole("navigation", { name: "Adventure tools" })
          .getByRole("region", { name: "Party inventory" }),
      ).toContainText("Bread crust");
    }
    const [leader, support] = guests;
    const tools = leader.getByRole("navigation", { name: "Adventure tools" });
    await expect(
      tools.getByRole("complementary", { name: "My Character" }),
    ).toBeVisible();
    // The goal sits with the next step, which comes before the map.
    const turn = (page: Page) => page.locator(".turn-panel");
    await expect(turn(leader)).toContainText("Current goal");
    await expect(tools.getByText(/Current goal/i)).toHaveCount(0);
    await expect(
      turn(leader).getByRole("heading", { name: /Your turn: choose/ }),
    ).toBeVisible();
    expect((await turn(leader).boundingBox())!.y).toBeLessThan(
      (await leader.locator(".scene-explorer").boundingBox())!.y,
    );
    await expect(
      leader.getByText(/You are hero|The lead hero proposes/),
    ).toHaveCount(0);
    await expect(
      support.getByRole("button", { name: "Take the lead" }),
    ).toBeVisible();
    await expect(support.getByRole("button", { name: /^Help / })).toBeVisible();
    await expect(
      support
        .locator(".room-sidebar")
        .getByRole("button", { name: "Characters" }),
    ).toBeVisible();
    await expect(
      support.getByRole("button", { name: "Change hero" }),
    ).toHaveCount(0);
    await expect(turn(support)).toContainText("is choosing a move");
    await expect(turn(support)).toContainText("Promise to find");
    await expect(support.locator("[data-propose]")).toHaveCount(0);
    await support.getByRole("button", { name: /^Help / }).click();
    await expect(turn(support)).toContainText("You’re helping");
    // The lead can propose at once, before this update reaches their screen.
    // A proposal that arrives while the GM reads the player view marks the tab.
    const views = dm.getByRole("tablist", { name: "View" });
    await views.getByRole("tab", { name: "Player view" }).click();
    const waiting = views.getByRole("tab", {
      name: /GM view.*Proposal waiting/,
    });
    await expect(waiting).toHaveCount(0);
    await propose(leader, "Promise to find");
    await expect(waiting.locator(".tab-marker")).toBeVisible({
      timeout: 12000,
    });
    await expect(dm.locator(".story")).toBeVisible();
    await expect(dm.locator("[data-pending]")).toContainText("Open GM view");
    await expect(dm.getByText(/GM only/)).toBeHidden();
    await expect(dm.locator("[data-propose]")).toHaveCount(0);
    await goal.getByRole("button", { name: /Review move/ }).click();
    await expect(
      views.getByRole("tab", { name: "GM view", selected: true }),
    ).toBeVisible();
    await expect(waiting).toHaveCount(0);
    await expect(dm.locator(".story")).toHaveCount(0);
    await expect(dm.locator(".dm-ruling")).toBeFocused();
    for (const page of [leader, support]) {
      await expect(turn(page)).toContainText("Waiting for the GM to decide", {
        timeout: 12000,
      });
      await expect(turn(page).locator(".moves")).toHaveCount(0);
    }
    await dm.getByRole("button", { name: "Confirm proposal" }).click();
    await expect(tools.locator("[data-trail]")).toContainText("1");
    await dm.getByRole("button", { name: /See exits/ }).click();
    await expect(dm.locator("[data-exit]")).toBeFocused();
    await dm.reload();
    await dm.getByRole("tab", { name: "Resume" }).click();
    await dm.getByText("Resume last room").click();
    await expect(dm.getByRole("button", { name: "Pause game" })).toBeVisible();
    await dm.setViewportSize({ width: 375, height: 720 });
    await dm.getByRole("button", { name: "Pause game" }).click();
    await expect(
      dm.getByRole("heading", { name: "Game paused" }),
    ).toBeVisible();
    await expect(
      leader.getByText("Waiting for the GM to resume", { exact: false }),
    ).toBeVisible({ timeout: 12000 });
    await expect(
      leader.getByRole("button", { name: "Resume game" }),
    ).toHaveCount(0);
    await dm.getByRole("button", { name: "Resume game" }).click();
    await expect(dm.getByRole("button", { name: "Pause game" })).toBeVisible();
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
});

test("one ready player and the DM can play the opening turn", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60000);
  const dm = await browser.newPage(),
    guest = await browser.newPage();
  try {
    await dm.goto("/");
    await host(dm);
    const start = dm.getByRole("button", { name: /Start adventure/ });
    await expect(start).toBeDisabled();
    const invite = await dm.getByTestId("invite").innerText();
    expect(invite).toMatch(/^[A-Z0-9]{4}$/);
    await guest.goto(baseURL!);
    await guest.getByRole("tab", { name: "Join" }).click();
    await guest.getByLabel("Room code").fill(invite.toLowerCase());
    await guest.getByText("Join room").click();
    await guest.setViewportSize({ width: 375, height: 740 });
    const wizard = guest.getByRole("dialog");
    await guest.setViewportSize({ width: 320, height: 480 });
    await wizard
      .locator(".modal-body")
      .evaluate((body) => (body.scrollTop = body.scrollHeight));
    await expect(wizard.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await expect(wizard.getByRole("button", { name: /Next/ })).toBeInViewport({
      ratio: 1,
    });
    await guest.setViewportSize({ width: 375, height: 740 });
    const next = wizard.getByRole("button", { name: /Next/ });
    await next.click();
    await wizard.getByLabel("Hero name").fill("Ash");
    await wizard.getByLabel("ancestry").selectOption("Elf");
    await wizard.getByLabel("appearance").selectOption("Blue robes");
    await next.click();
    await wizard.getByRole("button", { name: /Ranger ·/ }).click();
    await next.click();
    const stats = wizard.locator("dd");
    const before = await stats.allTextContents();
    expect(before).toHaveLength(6);
    await wizard.getByRole("button", { name: "Reroll stats" }).click();
    await expect.poll(() => stats.allTextContents()).not.toEqual(before);
    const after = await stats.allTextContents();
    await next.click();
    await expect(wizard.getByText("Ash · Elf · Blue robes")).toBeVisible();
    await expect(stats).toHaveText(after);
    await wizard.getByRole("button", { name: "Back" }).click();
    await expect(stats).toHaveText(after);
    await next.click();
    await expect(dm.getByText(/0 of 1 ready/)).toBeVisible();
    await expect(start).toBeDisabled();
    await guest.getByRole("button", { name: /Ready up/ }).click();
    await expect(wizard).toHaveCount(0);
    await guest
      .locator("summary")
      .filter({ hasText: /Ash.*Elf Ranger · Blue robes/ })
      .click();
    await expect(guest.locator(".sheet dd")).toHaveText(after);
    await expect(guest.locator(".room-sidebar")).toHaveCSS(
      "position",
      "static",
    );
    expect(
      await guest.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await start.click();
    const tools = guest.getByRole("navigation", { name: "Adventure tools" });
    const location = tools.getByRole("region", { name: "My Location" });
    const expandMap = location.getByRole("button", {
      name: "Expand scene map",
    });
    await expect(
      guest
        .getByRole("region", { name: "Explore the scene" })
        .getByRole("application"),
    ).toBeVisible({
      timeout: 12000,
    });
    await expect(guest.locator("[data-party]")).toBeHidden();
    await expandMap.click();
    await expect(
      guest.getByRole("dialog", { name: "Scene map" }).getByRole("application"),
    ).toBeVisible();
    await guest.getByRole("button", { name: "Close", exact: true }).click();
    await tools.getByRole("button", { name: "Journey" }).click();
    await expect(
      guest.getByRole("dialog").getByRole("img"),
    ).toHaveAccessibleName(/Visited route/);
    await guest.getByRole("button", { name: "Close", exact: true }).click();
    expect(
      await guest.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await propose(guest, "Promise to find");
    await dm.getByRole("button", { name: /Confirm proposal/ }).click();
    await expect(dm.getByRole("status")).toHaveCount(0);
    await dm.getByRole("tab", { name: "Player view" }).click();
    for (const page of [dm, guest]) {
      const outcome = page.getByRole("status");
      await expect(outcome).toContainText("Last action · Ash · Ranger");
      await expect(outcome).toContainText("Promise to find the festival bell");
      await expect(outcome).toContainText("The fiddler gives you until");
      await expect(page.locator("[data-party] [data-outcome]")).toHaveCount(0);
    }
    await dm.getByRole("tab", { name: "GM view" }).click();
    await dm.getByRole("button", { name: /Climb to the belfry/ }).click();
    await expect(guest.locator("[data-outcome]")).toHaveCount(0);
    await guest.setViewportSize({ width: 320, height: 540 });
    await guest.emulateMedia({ reducedMotion: "reduce" });
    await propose(guest, "Follow the tracks");
    await dm.getByRole("button", { name: /Confirm proposal/ }).click();
    const roll = (page: typeof dm) =>
      page.getByRole("dialog", { name: "Ash (Ranger) is rolling" });
    await expect(roll(dm)).toContainText("Rolling…");
    await expect(roll(dm)).toContainText(/Success!|Setback!/);
    await expect(roll(dm)).toContainText(/Dry stepping stones|Rain washes/);
    await expect(roll(guest)).toHaveText((await roll(dm).textContent()) ?? "", {
      timeout: 12000,
    });
    await expect(
      roll(guest).getByRole("button", { name: "Close" }),
    ).toBeInViewport({ ratio: 1 });
    await dm.keyboard.press("Escape");
    await expect(roll(dm)).toHaveCount(0);
    await expect(dm.locator("[data-exit]")).toBeFocused();
    await roll(guest).getByRole("button", { name: "Close" }).click();
    await dm.getByRole("button", { name: "Refresh room" }).click();
    await expect(roll(dm)).toHaveCount(0);
    // The GM can ask for any stat, DC and mix of dice. The player rolls them.
    await dm.getByRole("button", { name: "Ask for a roll" }).click();
    const form = dm.getByRole("dialog", { name: "Ask for a roll" });
    await expect(form.getByLabel("Hero")).toBeFocused();
    await form.getByLabel("Stat").selectOption("dex");
    await form.getByLabel("DC (optional)").fill("9");
    await form.getByLabel("d20").fill("0");
    await form.getByRole("button", { name: "Send roll request" }).click();
    await expect(form.getByRole("alert")).toContainText("between 1 and 12");
    await expect(form.getByLabel("d4")).toBeFocused();
    await form.getByLabel("d6").fill("3");
    await form.getByLabel("d8").fill("2");
    await form.getByLabel("Reason (optional)").fill("Cross the wet roof");
    await dm.keyboard.press("Escape");
    await expect(form).toHaveCount(0);
    await dm.getByRole("button", { name: "Ask for a roll" }).click();
    await expect(form.getByLabel("Reason (optional)")).toHaveValue(
      "Cross the wet roof",
    );
    await form.getByRole("button", { name: "Send roll request" }).click();
    await expect(
      dm.getByText(/Waiting for Ash · Ranger to roll/),
    ).toBeVisible();
    await guest
      .getByRole("button", { name: "Roll 3d6 + 2d8" })
      .click({ timeout: 12000 });
    for (const page of [guest, dm]) {
      await expect(roll(page)).toContainText("Cross the wet roof", {
        timeout: 12000,
      });
      await expect(roll(page)).toContainText(/Success!|Setback!/);
      await expect(roll(page).locator(".roll-values > span")).toHaveCount(5);
      await expect(roll(page)).toContainText(/\d \+ \d.* = \d+ vs DC 9/);
      await page.keyboard.press("Escape");
    }
    await expect(
      dm.getByRole("button", { name: "Ask for a roll" }),
    ).toBeVisible();
  } finally {
    await guest.close();
    await dm.close();
  }
});

test("room tabs show one panel and support keyboard navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const panel = page.getByRole("tabpanel");
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveAccessibleName(/^Join$/i);
  await page.getByLabel("Room code").fill("AB23");
  await page.getByRole("tab", { name: "Join" }).press("ArrowRight");
  await expect(panel).toHaveAccessibleName(/^Host$/i);
  await page.getByRole("tab", { name: "Host" }).press("End");
  await expect(panel).toHaveAccessibleName(/^Resume$/i);
  await expect(page.getByLabel("Room code")).toBeHidden();
  await page.getByRole("tab", { name: "Resume" }).press("Home");
  await expect(page.getByLabel("Room code")).toHaveValue("AB23");
});

test("rejected codes remain correctable and recovery clears on dismissal", async ({
  page,
}) => {
  await page.route("**/api/practice/{join,recover}", (route) =>
    route.fulfill({ status: 403, json: {} }),
  );
  await page.goto("/");
  await page.getByRole("tab", { name: "Join" }).click();
  const field = page.getByLabel("Room code");
  await field.fill("AB23");
  await page.getByRole("button", { name: "Join room" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("AB23");
  await expect(field).toHaveAccessibleDescription(/Access unavailable/);
  await field.fill("AB24");
  await expect(
    page.getByRole("alert").filter({ hasText: /Access unavailable/ }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: "Resume" }).click();
  const toggle = page.getByText("Use a private return code", { exact: true });
  await toggle.click();
  const recovery = page.getByLabel("Private return code", { exact: true });
  await recovery.fill("a".repeat(48));
  await page.getByRole("button", { name: "Reclaim seat" }).click();
  await expect(recovery).toBeFocused();
  await expect(recovery).toHaveAccessibleDescription(/Access unavailable/);
  await toggle.click();
  await expect(recovery).toHaveValue("");
});

test("leaving a room asks about an unsaved return code", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await host(page);
  const leave = page.getByRole("button", { name: "Back to rooms" });
  await expect(page).toHaveTitle(/.+ · Dungeon Party$/);
  const confirmation = page.getByRole("alertdialog");
  await leave.click();
  await expect(
    confirmation.getByRole("button", { name: "Stay" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(leave).toBeFocused();
  await page.getByRole("button", { name: "Copy code" }).click();
  await expect(page.getByText(/^Copied\./)).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(/^[a-f0-9]{48}$/.test(copied)).toBe(true);
  await leave.click();
  await expect(confirmation).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Resume" })).toBeVisible();
  await expect(page).toHaveTitle("Dungeon Party");
});

test("the room chooser separates choosing, creating and solo rehearsal", async ({
  page,
}) => {
  const created: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/practice/rooms"))
      created.push(request.url());
  });
  await page.goto("/");
  await page.getByRole("tab", { name: "Host" }).click();
  const adventure = page.getByRole("radio").first();
  await adventure.check();
  await expect(adventure).toBeChecked();
  expect(created).toHaveLength(0);
  const solo = page.getByRole("button", { name: "Start solo rehearsal" });
  await solo.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Choose your adventure" }),
  ).toBeFocused();
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to rooms" }).click();
  await expect(solo).toBeFocused();
  await solo.click();
  await page.locator(".choice").first().click();
  await expect(page.locator("[data-table]")).toBeVisible();
  await page.getByRole("button", { name: "Back to rooms" }).click();
  await page.getByRole("button", { name: "Stay" }).click();
  await expect(page.locator("[data-table]")).toBeVisible();
  await page.getByRole("button", { name: "Back to rooms" }).click();
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page.getByRole("tablist")).toBeVisible();
});

test("a refused resume does not mention an invitation", async ({ page }) => {
  await page.route("**/api/practice/rooms/*/view", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("dungeon.lastRoom", crypto.randomUUID()),
  );
  await page.getByRole("tab", { name: "Resume" }).click();
  await page.getByRole("button", { name: "Resume last room" }).click();
  const alert = page.locator("section > [role=alert]");
  await expect(alert).toContainText("The room may have been deleted");
  await expect(alert).not.toContainText(/invitation/i);
});
