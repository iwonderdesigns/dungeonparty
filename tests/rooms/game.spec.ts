import postgres from "postgres";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  test,
  expect,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";
import { openTab, propose } from "../moves";
import { blankAction } from "../../src/contracts/adventure";
import { glyphAt } from "../../src/contracts/maps";
import { readinessIssues } from "../../src/server/readiness";
import { compile } from "../../src/server/compile";
import { arrive, atlasView, layoutFor } from "../../src/engine/fog";
import { project, initial, resolve } from "../../src/engine/game";
import story from "../../campaigns/bellbringers.json";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";

/** The opening scene once three heroes have joined. */
function readyParty(pkg: ReturnType<typeof compile>) {
  let state = initial(pkg);
  for (const kind of [0, 1, 2])
    state = resolve(pkg, state, "guest", {
      type: "recruit",
      kind,
      commandId: crypto.randomUUID(),
      observedSeq: String(kind),
      sceneVisit: 1,
    })!;
  return state;
}

// Use the same restricted loopback connection as the app. Advance only the
// deadline of the synthetic room created by this test.
async function expireLease(roomId: string) {
  if (!process.env.DATABASE_URL && existsSync(".env.local"))
    process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL;
  if (
    !url ||
    !/^postgres(ql)?:\/\/dungeon_runtime:[\w%-]+@127\.0\.0\.1:\d+\/postgres$/.test(
      url,
    )
  )
    throw Error("A local dungeon_runtime connection is required");
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const rows =
      await sql`update dungeon.rooms set dm_deadline=now()-interval '1 second'
       where id=${roomId} and phase='active' returning id`;
    expect(rows.length).toBe(1);
  } finally {
    await sql.end();
  }
}

async function boot(url: string, readiness = "/") {
  if (
    await fetch(url).then(
      () => true,
      () => false,
    )
  )
    throw Error("Stop the server on port 3197 before testing");
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3197",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        APP_ORIGIN: url,
        ENABLE_LOCAL_ROOMS: "1",
        ENABLE_LOCAL_FIXTURES: "0",
      },
    },
  );
  const done = once(child, "exit");
  async function stop() {
    child.kill("SIGTERM");
    await done;
  }
  try {
    await expect
      .poll(
        async () => {
          if (child.exitCode !== null) return false;
          return fetch(url + readiness).then(
            (r) => r.ok,
            () => false,
          );
        },
        { timeout: 45000 },
      )
      .toBe(true);
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}
async function hostRoom(page: Page, title: string) {
  await page.getByRole("tab", { name: "Host" }).click();
  await page.getByRole("radio", { name: title }).check();
  await click(page, "Create room");
}
function click(page: Page, name: string) {
  return page.getByRole("button", { name }).click();
}
async function post(req: Request, body: unknown = req.postDataJSON()) {
  const headers = await req.allHeaders();
  return req
    .frame()
    .page()
    .request.post(req.url(), {
      headers: {
        authorization: headers.authorization,
        origin: headers.origin,
        ...(headers["idempotency-key"]
          ? { "idempotency-key": headers["idempotency-key"] }
          : {}),
      },
      data: body,
    });
}

for (const pkg of [tower, train])
  test(pkg.title + " durable seats", async ({ browser, baseURL }) => {
    test.setTimeout(100000);
    let stop = await boot(baseURL!);
    const pages = await Promise.all(
      Array.from({ length: 5 }, () => browser.newPage()),
    );
    for (const page of pages) page.setDefaultTimeout(15000);
    const [dm, a, b, first, second] = pages;
    try {
      for (const p of pages) await p.goto("/");
      const created = dm.waitForRequest("**/api/v1/rooms");
      await hostRoom(dm, pkg.title);

      const invite = await dm.getByTestId("invite").innerText();
      expect((await post(await created)).status()).toBe(200);
      async function enter(page: Page, code: string) {
        await page.getByRole("tab", { name: "Join" }).click();
        await page.getByLabel("Room code").fill(code);
        await click(page, "Join room");
        await page.getByText("Save private return code").click();
        const saved = await page.getByTestId("secret").innerText();
        await click(page, "I saved");
        return saved;
      }
      const join = a.waitForRequest("**/api/v1/join");
      const [secret] = await Promise.all([enter(a, invite), enter(b, invite)]);
      await expect(dm.getByText("Party · 2 of 2 ready")).toBeVisible({
        timeout: 12000,
      });
      await expect(
        a.getByText(/Local multiplayer|Player · \d+ players? ·/i),
      ).toHaveCount(0);
      if (process.env.REQUIRE_REALTIME === "1")
        await expect(
          dm.getByRole("button", { name: "Refresh room" }),
        ).toHaveAttribute("data-connection", "Live", { timeout: 10000 });
      await click(dm, "Start adventure");
      await expect(dm.getByText(/GM only/)).toBeVisible();
      const snapshot = a.waitForResponse("**/view");
      await click(a, "Refresh room");
      const response = await snapshot;
      const { roomId } = await response.json();
      expect(response.headers()["cache-control"]).toContain("no-store");
      for (const hidden of [
        pkg.scenes[0].dm.secret!,
        pkg.scenes[1].read,
        "effects",
        "facts",
        invite,
        secret,
      ])
        expect((await response.text()).includes(hidden)).toBe(false);
      expect((await a.request.get(response.url())).status()).toBe(401);
      expect(
        (
          await a.request.get(response.url(), {
            headers: { Authorization: "Bearer invalid" },
          })
        ).status(),
      ).toBe(401);
      const proposal = a.waitForRequest("**/commands");
      await propose(a);
      await expect(a.getByText(/Awaiting/)).toBeVisible();
      const req = await proposal;
      const confirm = {
        type: "confirm",
        commandId: crypto.randomUUID(),
        proposalId: req.postDataJSON().commandId,
        observedSeq: "4",
        sceneVisit: 1,
      };
      expect((await post(req, confirm)).status()).toBe(409);
      await click(dm, "Refresh room");
      await click(dm, "Pause game");
      await expect(b.getByText("Game paused")).toBeVisible({ timeout: 12000 });
      expect((await post(req, { ...confirm, observedSeq: "5" })).status()).toBe(
        409,
      );
      await click(dm, "Resume game");
      await expect(dm.getByText(/Awaiting/)).toBeVisible();
      confirm.observedSeq = "6";
      const pending = dm.waitForRequest("**/commands");
      await dm.route("**/commands", (r) => r.abort(), { times: 1 });
      await click(dm, "Confirm proposal");
      const command = await pending;
      const results = await Promise.all([
        post(command),
        post(command, confirm),
      ]);
      expect(results.map((r) => r.status()).sort()).toEqual([200, 409]);
      const winner = results[0].ok() ? command.postDataJSON() : confirm;
      expect(await (await post(command, winner)).json()).toMatchObject({
        replayed: true,
        acceptedSeq: "7",
      });
      expect((await post(command, { ...winner, sceneVisit: 2 })).status()).toBe(
        409,
      );
      for (const p of [dm, a, b]) await p.goto("about:blank");
      await stop();
      stop = await boot(baseURL!);
      for (const p of [dm, a, b]) {
        await p.goto("/");
        await p.getByRole("tab", { name: "Resume" }).click();
        await click(p, "Resume last");
        const items =
          p === dm
            ? p.getByRole("region", { name: "Party inventory" })
            : await openTab(p, "Items");
        await expect(
          items.getByText(pkg.items[0], { exact: true }),
        ).toBeVisible();
      }
      async function claim(page: Page) {
        await page.goto("/");
        const response = page.waitForResponse("**/recover");
        await page.getByRole("tab", { name: "Resume" }).click();
        await page.getByText("Use a private return code").click();
        await page.getByLabel("Private return code").fill(secret);
        await click(page, "Reclaim seat");
        return { page, result: await response };
      }
      const claims = await Promise.all([claim(first), claim(second)]);
      expect(claims.map((c) => c.result.status()).sort()).toEqual([200, 404]);
      const { page: replacement, result } = claims.find((c) => c.result.ok())!;
      await replacement.getByText("Save private return code").click();
      const rotated = await replacement.getByTestId("secret").innerText();
      expect(rotated !== secret).toBeTruthy();
      await click(replacement, "I saved");
      await expect(
        (await openTab(replacement, "Items")).getByText(pkg.items[0]),
      ).toBeVisible();
      expect((await post(result.request())).status()).toBe(200);
      expect(
        (
          await post(claims.find((c) => !c.result.ok())!.result.request())
        ).status(),
      ).toBe(404);
      expect((await post(await join)).status()).toBe(409);
      // Reconstruct from captured headers after navigation.
      expect((await post(req)).status()).toBe(404);
      await expect(a.locator("section [role=alert]")).toContainText(
        "Access unavailable",
        { timeout: 12000 },
      );
      const headers = await command.allHeaders();
      const headersDM = {
        authorization: headers.authorization,
        origin: headers.origin,
      };
      const base = "/api/v1/rooms/" + roomId;
      const heartbeat = () =>
        dm.request.post(base + "/heartbeat", { headers: headersDM, data: {} });
      expect((await (await heartbeat()).json()).active).toBe(true);
      expect(
        (
          await b.request.post(base + "/heartbeat", {
            headers: {
              authorization: (await result.request().allHeaders())
                .authorization,
              origin: headers.origin,
            },
            data: {},
          })
        ).status(),
      ).toBe(403);
      await expireLease(roomId);
      const version = async () =>
        (
          await dm.request.get(base + "/version", { headers: headersDM })
        ).json();
      expect(await version()).toMatchObject({
        phase: "paused",
        observedSeq: "7",
      });
      expect(
        (
          await post(command, {
            type: "advance",
            exit: 0,
            sceneVisit: 1,
            observedSeq: "7",
            commandId: crypto.randomUUID(),
          })
        ).status(),
      ).toBe(409);
      expect((await (await heartbeat()).json()).active).toBe(false);
      expect(await version()).toMatchObject({
        phase: "paused",
        observedSeq: "8",
      });
      await click(dm, "Refresh room");
      await click(dm, "Resume game");
      await expect(
        dm
          .getByRole("region", { name: "Party inventory" })
          .getByText(pkg.items[0]),
      ).toBeVisible();
      await b.context().setOffline(true);
      await expect(b.getByText(/Connection interrupted/)).toBeVisible();
      await click(dm, "Continue with the item");
      await dm.getByRole("tab", { name: "Player view" }).click();
      await expect(dm.getByText(pkg.scenes[1].read)).toBeVisible();
      await b.context().setOffline(false);
      await expect(b.getByText(pkg.scenes[1].read)).toBeVisible({
        timeout: 12000,
      });
      expect(await version()).toMatchObject({
        phase: "ended",
        observedSeq: "10",
      });
    } finally {
      await Promise.all(pages.map((p) => p.close()));
      await stop();
    }
  });

test("workshop publishes once, restores and revokes staff access", async ({
  browser,
  baseURL,
}) => {
  test.skip(
    process.env.TEST_WORKSHOP !== "1" || process.env.GITHUB_ACTIONS !== "true",
    "Disposable CI stack only",
  );
  test.setTimeout(150000);
  const { execFileSync } = await import("node:child_process");
  const { createClient } = await import("@supabase/supabase-js");
  const local = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  );
  if (
    local.API_URL !== "http://127.0.0.1:55321" ||
    new URL(local.DB_URL).hostname !== "127.0.0.1"
  )
    throw Error("Expected local stack");
  const owner = postgres(local.DB_URL, { max: 1 });
  const auth = createClient(
    local.API_URL,
    local.SERVICE_ROLE_KEY || local.SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).auth;
  const email = "staff-" + crypto.randomUUID() + "@example.com";
  const password = crypto.randomUUID();
  let stop = await boot(baseURL!);
  const [editor, old, recent] = await Promise.all([
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
  ]);
  try {
    const {
      data: { user },
    } = await auth.admin.createUser({ email, password, email_confirm: true });
    if (!user) throw Error("Staff enrollment failed");
    await owner`insert into dungeon.staff_roles(user_id,role) values(${user.id},'author'),(${user.id},'designer'),(${user.id},'publisher')`;
    async function host(page: Page, title: string) {
      await page.goto("/");
      await hostRoom(page, title);
      await expect(page.getByTestId("invite")).toBeVisible();
    }
    await host(old, tower.title);
    await editor.goto("/admin");
    await editor.getByLabel("Staff email").fill(email);
    await editor.getByLabel("Password").fill(password);
    await click(editor, "Sign in");
    const status = editor.getByRole("status");
    await expect(status).toHaveText("Signed in.");
    const updated = {
      ...tower,
      title: "Workshop revision",
      version: "workshop-2",
    };
    await editor.getByLabel("Adventure JSON").setInputFiles({
      name: "revision.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(updated)),
    });
    await click(editor, "Validate and run");
    await expect(status).toContainText("Draft saved");
    await editor.getByLabel("Preset version").fill("workshop-2");
    await editor.getByLabel("Minimum players").fill("3");
    await click(editor, "Save preset");
    await expect(status).toHaveText("Preset saved.");
    for (const kind of ["campaign", "preset"])
      await editor
        .locator('select[name="' + kind + '"]')
        .selectOption({ index: 1 });
    const request = editor.waitForRequest(
      (r) =>
        r.url().endsWith("/api/v1/admin") &&
        r.postDataJSON().type === "publish",
    );
    await click(editor, "Publish selection");
    await expect(status).toContainText("Published");
    const original = await request;
    await host(recent, updated.title);
    const list = await (await post(original, { type: "list" })).json();
    const expected = list.releases.find(
      (r: { current: boolean }) => r.current,
    ).id;
    const race = await Promise.all(
      [1, 2].map(() =>
        post(original, {
          ...original.postDataJSON(),
          expected,
          requestId: crypto.randomUUID(),
        }),
      ),
    );
    expect(race.map((r) => r.status()).sort()).toEqual([200, 409]);
    await click(editor, "Refresh");
    await expect(status).toHaveText("Updated.");
    await editor
      .getByRole("button", {
        name: `Restore ${tower.id} ${tower.version} with practice-v1`,
      })
      .click();
    await expect(status).toContainText("Restored");
    await expect(
      editor.getByRole("heading", { name: /GM adventures/ }),
    ).toHaveCount(0);
    await owner`insert into dungeon.staff_roles(user_id,role) values(${user.id},'operator')`;
    await owner`insert into dungeon.adventures(owner_id,draft,archived)
      values(${user.id},'{"title":"Archived test","scenes":[]}'::jsonb,true)`;
    await click(editor, "Refresh");
    const entry = editor.getByRole("row").filter({ hasText: "Archived test" });
    await expect(entry).toContainText(email);
    await editor.reload();
    await expect(entry).toBeVisible();
    const disposable = await browser.newPage();
    try {
      await host(disposable, tower.title);
      const reference = await disposable.evaluate(() =>
        localStorage.getItem("dungeon.lastRoom")!.slice(0, 8),
      );
      await editor.getByRole("tab", { name: "Rooms" }).click();
      const campaign = editor.getByRole("row").filter({ hasText: reference });
      await expect(campaign).toContainText("Open lobby");
      const deleteRoom = campaign.getByRole("button", {
        name: /Delete room/,
      });
      await deleteRoom.click();
      await editor
        .getByRole("alertdialog")
        .getByRole("button", { name: "Cancel" })
        .click();
      await expect(campaign).toBeVisible();
      await deleteRoom.click();
      await editor
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete room" })
        .click();
      await expect(status).toHaveText("Room deleted.");
      await expect(campaign).toHaveCount(0);
      await expect(disposable.getByText(/Access unavailable/)).toBeVisible({
        timeout: 35000,
      });
    } finally {
      await disposable.close();
    }
    await editor.getByRole("tab", { name: "Adventures" }).click();
    await expect(entry).toBeVisible();
    const remove = entry.getByRole("button", { name: /Delete/ });
    await remove.click();
    await editor
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(entry).toBeVisible();
    await remove.click();
    await editor
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete adventure" })
      .click();
    await expect(status).toHaveText("Adventure deleted.");
    await expect(entry).toHaveCount(0);
    await owner`update dungeon.staff_roles set active=false where user_id=${user.id}`;
    expect((await post(original, { type: "list" })).status()).toBe(403);
    // A verified creator needs no active staff grants.
    await editor.goto("/adventures");
    await editor.getByLabel("Email", { exact: true }).fill(email);
    await editor.getByLabel("Password", { exact: true }).fill(password);
    await click(editor, "Sign in");
    await editor.getByRole("link", { name: /New adventure/ }).click();
    await click(editor, "Starter template");
    await editor
      .getByLabel("Title", { exact: true })
      .fill("Private lighthouse");
    const intro = editor.getByRole("textbox", { name: /^Introduction/ });
    await intro.fill("Wind rises");
    await intro.selectText();
    await editor.getByRole("button", { name: /^Expand Introduction/ }).click();
    const expanded = editor.locator("dialog:modal");
    await expanded.getByRole("button", { name: "Bold" }).click();
    await expect(expanded.locator(".md-strong")).toHaveText("**Wind rises**");
    await intro.press("Escape");
    await expect(expanded).toHaveCount(0);
    await expect(intro).toHaveValue("**Wind rises**");
    await expect(editor.getByText("✓ Saved")).toBeVisible();
    await editor.reload();
    await expect(editor.getByLabel("Title", { exact: true })).toHaveValue(
      "Private lighthouse",
    );
    await expect(intro).toHaveValue("**Wind rises**");
    await editor.getByRole("tab", { name: "Story Map" }).click();
    const atlas = editor.locator(".story-atlas");
    expect(
      await atlas.evaluate((map) => {
        const frame = map.closest(".story-atlas-scroll")!;
        return (
          map.clientWidth >= frame.clientWidth &&
          map.clientHeight >= frame.clientHeight
        );
      }),
    ).toBe(true);
    const upload = editor.getByLabel("Story map background");
    await upload.setInputFiles({
      name: "invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
    await expect(editor.getByText(/Choose a still PNG/)).toBeVisible();
    const { default: sharp } = await import("sharp");
    const image = await sharp({
      create: { width: 1500, height: 800, channels: 3, background: "#5795b3" },
    })
      .png()
      .toBuffer();
    await upload.setInputFiles({
      name: "map.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(atlas).toHaveCSS("background-size", "1500px 800px");
    const pins = editor.locator(".story-atlas-pin");
    await pins.first().press("ArrowRight");
    await expect(editor.getByText("✓ Saved")).toBeVisible();
    let releaseBackground!: () => void;
    const pendingBackground = new Promise<void>((resolve) => {
      releaseBackground = resolve;
    });
    await editor.route(
      "**/api/v1/story-background/*/*",
      async (route) => {
        await pendingBackground;
        await route.continue();
      },
      { times: 1 },
    );
    try {
      await editor.reload();
      await expect(atlas).toHaveCSS("background-image", /^conic-gradient/);
    } finally {
      releaseBackground();
    }
    await expect(pins.first()).toHaveCSS("left", "122px");
    await expect(atlas).toHaveCSS("background-size", "1500px 800px");
    await click(editor, "Reset background");
    await expect(atlas).toHaveCSS("background-image", /^url\(/);
    await expect(atlas).not.toHaveCSS("background-image", /blob:/);
    await editor.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(atlas).toHaveCSS("background-size", "1500px 800px");
    await click(editor, "Zoom out");
    const tools = editor.getByRole("group", { name: "Story map tools" });
    await expect(tools.getByRole("button", { name: "Fog of War" })).toHaveText(
      "Fog of War",
    );
    for (const label of [
      "Zoom in",
      "Zoom out",
      "Replace background",
      "Reset background",
    ]) {
      const button = tools.getByRole("button", { name: label, exact: true });
      await expect(button).toHaveText("");
      await expect(button.locator("svg")).toBeVisible();
    }
    await expect(tools.getByRole("button", { name: "Fit map" })).toHaveText(
      "80%",
    );
    expect((await atlas.boundingBox())!.width).toBeCloseTo(1200);
    expect((await pins.first().boundingBox())!.width).toBeCloseTo(112);
    await editor.getByRole("button", { name: /Place scene/ }).click();
    await atlas.click({ position: { x: 160, y: 252 } });
    await expect(pins).toHaveCount(4);
    await expect(pins.last()).toHaveCSS("left", "200px");
    await expect(pins.last()).toHaveCSS("top", "315px");
    await click(editor, "Fit map");
    expect(
      await editor
        .locator(".story-atlas-scroll")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.scrollHeight <= el.clientHeight + 1,
        ),
    ).toBe(true);
    const fittedWidth = (await atlas.boundingBox())!.width;
    await click(editor, "Zoom in");
    expect((await atlas.boundingBox())!.width).toBeCloseTo(
      fittedWidth * 1.25,
      1,
    );
    await editor.getByRole("tab", { name: "Items & Facts" }).click();
    await editor.getByRole("tab", { name: "Story Map" }).click();
    await expect(atlas).toHaveCSS("background-size", "1500px 800px");
    const inspector = editor.getByRole("complementary", {
      name: "Selected scene",
    });
    await expect(inspector.locator("input, textarea, select")).toHaveCount(0);
    await click(editor, "Full screen");
    const fullMap = editor.locator(".story-editor:modal");
    await expect(fullMap).toBeVisible();
    await expect(tools.getByRole("button").last()).toHaveAccessibleName(
      "Exit full screen",
    );
    const helpButton = tools.getByRole("button", { name: "Story Map help" });
    await helpButton.click();
    const help = editor.getByRole("dialog", { name: "Story Map help" });
    await expect(help).toContainText("Connect route");
    await editor.keyboard.press("Escape");
    await expect(help).toBeHidden();
    await expect(helpButton).toBeFocused();
    await expect(fullMap).toBeVisible();
    await expect(inspector).toBeInViewport();
    await expect(atlas).toBeInViewport();
    await click(editor, "Edit scene");
    const sceneEditor = editor.getByRole("dialog", {
      name: /^Edit scene ·/,
    });
    await expect(sceneEditor).toBeVisible();
    const name = sceneEditor.getByLabel("Scene name");
    await name.fill("Cliff path");
    await expect(pins.last()).toContainText("Cliff path");
    const read = sceneEditor.getByRole("textbox", { name: "Read aloud" });
    const copy = "**Wind** rises\nTwo\nThree\nFour\nFive";
    await read.fill(copy);
    await read.press("Escape");
    await expect(sceneEditor).toBeHidden();
    await expect(fullMap).toBeVisible();
    await editor.keyboard.press("Escape");
    await expect(fullMap).toHaveCount(0);
    await expect(inspector).toBeVisible();
    const excerpt = inspector.locator(".rich-text").first();
    await expect(excerpt.locator("strong")).toHaveText("Wind");
    expect(
      await excerpt.evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);
    await click(editor, "Edit scene");
    await expect(read).toHaveValue(copy);
    await editor.getByRole("tab", { name: "Scene map", exact: true }).click();
    const sceneGrid = editor.getByRole("application", { name: /Scene grid/ });
    const objects = sceneGrid.locator("[data-piece]");
    const originalCount = await objects.count();
    // The adventure bar behind this dialog has its own Undo.
    const undoMap = sceneEditor.getByRole("button", {
      name: "Undo",
      exact: true,
    });
    await editor.getByRole("tab", { name: "Objects", exact: true }).click();
    await click(editor, "Browse objects");
    await click(editor, "Custom");
    const drawer = editor.getByRole("dialog", { name: "New custom object" });
    await drawer.getByLabel("Object name").fill("Blue sign");
    await drawer.getByLabel("Custom object image").setInputFiles({
      name: "sign.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(drawer.locator('image[href^="blob:"]')).toHaveCount(1);
    await click(editor, "Create and place");
    await sceneGrid.press("Enter");
    await sceneGrid.press("Escape");
    await expect(sceneGrid.locator('image[href^="blob:"]')).toHaveCount(1);
    await undoMap.click();
    await expect(objects).toHaveCount(originalCount);
    await editor.getByRole("tab", { name: "Objects", exact: true }).click();
    await click(editor, "Browse objects");
    await editor
      .getByRole("group", { name: "Map objects" })
      .getByRole("button", { name: "Door", exact: true })
      .click();
    await expect(sceneGrid).toBeFocused();
    const size = (await sceneGrid.boundingBox())!;
    for (const fraction of [0.4, 0.6]) {
      await sceneGrid.click({
        position: { x: size.width * fraction, y: size.height * 0.5 },
      });
      await expect(
        editor.locator(".piece-panel .inspector strong").first(),
      ).toContainText("Door");
    }
    await sceneGrid.press("Escape");
    await expect(objects).toHaveCount(originalCount + 2);
    const firstDoor = objects.nth(originalCount);
    const secondDoor = objects.nth(originalCount + 1);
    await firstDoor.click();
    const linkedItem = sceneEditor.getByRole("combobox", {
      name: "Linked item",
    });
    await linkedItem.selectOption({ label: "Spare lens" });
    await click(editor, "Edit item");
    const editItem = editor.getByRole("dialog", {
      name: "Edit item",
      exact: true,
    });
    await expect(editItem.getByLabel("Item name")).toHaveValue("Spare lens");
    await editItem.getByLabel("Item name").fill("Silver lens");
    await click(editor, "Save changes");
    await expect(linkedItem.locator("option:checked")).toHaveText(
      "Silver lens",
    );
    await undoMap.click();
    await expect(linkedItem.locator("option:checked")).toHaveText("Spare lens");
    await undoMap.click();
    await expect(linkedItem).toHaveValue("");
    await secondDoor.click({ modifiers: ["Shift"] });
    const countLabel = editor.getByText("2 objects selected", { exact: true });
    await expect(countLabel).toBeVisible();
    const firstX = Number(await firstDoor.getAttribute("x"));
    const secondX = Number(await secondDoor.getAttribute("x"));
    const firstY = Number(await firstDoor.getAttribute("y"));
    const dragCells = async (x: number, y: number, dx: number, dy: number) => {
      const rect = (await sceneGrid.boundingBox())!;
      const cell = rect.width / 20;
      const startX = rect.x + (x + 0.5) * cell;
      const startY = rect.y + (y + 0.5) * cell;
      await editor.mouse.move(startX, startY);
      await editor.mouse.down();
      await editor.mouse.move(startX + dx * cell, startY + dy * cell, {
        steps: 4,
      });
      await editor.mouse.up();
    };
    await dragCells(secondX / 16, firstY / 16, 1, -1);
    await expect(firstDoor).toHaveAttribute("x", String(firstX + 16));
    await expect(secondDoor).toHaveAttribute("x", String(secondX + 16));
    await expect(firstDoor).toHaveAttribute("y", String(firstY - 16));
    await expect(secondDoor).toHaveAttribute("y", String(firstY - 16));
    await undoMap.click();
    await expect(firstDoor).toHaveAttribute("x", String(firstX));
    await expect(secondDoor).toHaveAttribute("x", String(secondX));
    await sceneGrid.press("Escape");
    await expect(countLabel).toBeHidden();
    await dragCells(
      firstX / 16 - 1,
      firstY / 16 - 1,
      (secondX - firstX) / 16 + 2,
      2,
    );
    await expect(countLabel).toBeVisible();
    await dragCells(firstX / 16, firstY / 16, 18 - firstX / 16, 0);
    await expect(
      editor.getByText("Keep the entire group inside the grid."),
    ).toBeVisible();
    await expect(firstDoor).toHaveAttribute("x", String(firstX));
    await expect(secondDoor).toHaveAttribute("x", String(secondX));
    await click(editor, "Delete 2 objects");
    await expect(objects).toHaveCount(originalCount);
    await expect(countLabel).toBeHidden();
    await undoMap.click();
    await expect(objects).toHaveCount(originalCount + 2);
    await firstDoor.click();
    await secondDoor.click({ modifiers: ["Shift"] });
    await sceneGrid.press("Backspace");
    await expect(objects).toHaveCount(originalCount);
    await undoMap.click();
    await expect(objects).toHaveCount(originalCount + 2);
    await undoMap.click();
    await expect(objects).toHaveCount(originalCount + 1);
    await undoMap.click();
    await expect(objects).toHaveCount(originalCount);
    await sceneEditor
      .getByRole("button", { name: "Done", exact: true })
      .click();
    const heading = inspector.getByRole("heading", { level: 2 }).first();
    await expect(heading).toHaveText("Cliff path");
    await editor.getByRole("tab", { name: "Items & Facts" }).click();
    await editor.getByRole("tab", { name: "Story Map" }).click();
    await expect(heading).toHaveText("Cliff path");
    await pins.first().click();
    await expect(heading).toHaveText("The lighthouse");
    await click(editor, "Edit scene");
    const routeCard = sceneEditor.getByRole("button", {
      name: /Light the beacon/,
    });
    await expect(routeCard).toContainText("Destination · Dawn");
    await expect(routeCard).toContainText("Requires Spare lens");
    await routeCard.click();
    const routeDialog = editor.getByRole("dialog", { name: "Edit route" });
    await expect(routeDialog.getByLabel("Route label")).toHaveValue(
      "Light the beacon",
    );
    await expect(
      routeDialog.getByRole("group", { name: /Action icon/ }),
    ).toHaveCount(0);
    await routeDialog
      .getByLabel("Destination")
      .selectOption({ label: "Torchlight" });
    await routeDialog.getByLabel("Requires").selectOption("");
    await routeDialog.getByRole("button", { name: "Done" }).click();
    await expect(routeCard).toContainText("Destination · Torchlight");
    await expect(routeCard).toContainText("No requirements");
    await routeCard.click();
    await editor.keyboard.press("Escape");
    await expect(routeCard).toBeFocused();
    await sceneEditor
      .getByRole("button", { name: "Done", exact: true })
      .click();
    await click(editor, "Undo");
    await click(editor, "Undo");
    await click(editor, "Edit scene");
    await expect(routeCard).toContainText("Destination · Dawn");
    const actionCard = sceneEditor.getByRole("button", {
      name: /Search the stairs/,
    });
    await expect(actionCard.locator('[data-glyph="hand"]')).toBeVisible();
    await actionCard.click();
    const actionEditor = editor.getByRole("dialog", { name: "Edit action" });
    await actionEditor
      .getByRole("button", { name: "Search", exact: true })
      .click();
    await actionEditor.getByLabel("Ability check").selectOption("wis");
    await actionEditor.getByRole("button", { name: "Done" }).click();
    await expect(actionCard).toContainText("WIS · Perception · DC 12");
    await expect(actionCard.locator('[data-glyph="search"]')).toBeVisible();
    await actionCard.click();
    const reward = actionEditor.getByLabel("Give item or set fact");
    const requirement = actionEditor
      .getByRole("combobox", { name: "Requires" })
      .first();
    await reward.selectOption({ label: "Add fact…" });
    const factName = editor.getByLabel("Fact name");
    await factName.fill("Spare lens");
    await expect(
      editor.getByRole("button", { name: "Add and select" }),
    ).toBeDisabled();
    await factName.press("Escape");
    await click(editor, "Discard changes");
    await expect(reward).toHaveValue("lens");
    await reward.selectOption({ label: "Add item…" });
    const addItem = editor.getByRole("dialog", {
      name: "Add item",
      exact: true,
    });
    const itemHero = addItem.locator(".image-field");
    await expect(itemHero.locator(".add-image")).toBeVisible();
    await expect(
      itemHero.getByRole("button", { name: "Add image" }),
    ).toBeVisible();
    await editor.getByLabel("Item name").fill("Signal flag");
    const picture = {
      name: "illustration.png",
      mimeType: "image/png",
      buffer: image,
    };
    await editor.getByLabel("Item image").setInputFiles(picture);
    await expect(itemHero.locator(".image-preview")).toBeVisible();
    await expect(itemHero.locator(".add-image")).toHaveCount(0);
    const itemFooter = addItem.locator(".modal-actions");
    const originalFooter = await itemFooter.boundingBox();
    await addItem
      .locator(".modal-body")
      .evaluate((body) => (body.scrollTop = body.scrollHeight));
    await expect(itemFooter).toBeInViewport({ ratio: 1 });
    expect((await itemFooter.boundingBox())?.y).toBe(originalFooter?.y);
    await click(editor, "Add and select");
    await expect(reward.locator("option:checked")).toHaveText("Signal flag");
    for (const name of ["Before Action", "On Success"]) {
      const slot = actionEditor.getByRole("group", { name, exact: true });
      await expect(slot.locator(".add-image")).toBeVisible();
      await slot.getByLabel(name + " image").setInputFiles(picture);
      await expect(slot.locator(".image-preview")).toBeVisible();
      for (const label of ["Replace image", "Remove image"]) {
        await expect(slot.getByRole("button", { name: label })).toBeVisible();
      }
    }
    await requirement.selectOption({ label: "Add fact…" });
    await editor.getByLabel("Fact name").fill("Tower unlocked");
    await editor.keyboard.press("Enter");
    await expect(requirement.locator("option:checked")).toHaveText(
      "Tower unlocked",
    );
    await expect(
      reward.getByRole("option", { name: "Tower unlocked" }),
    ).toHaveCount(1);
    await editor.keyboard.press("Escape");
    await expect(actionEditor).toBeHidden();
    await expect(actionCard).toContainText("Tower unlocked");
    await sceneEditor
      .getByRole("button", { name: "Done", exact: true })
      .click();
    await editor.getByRole("tab", { name: "Items & Facts" }).click();
    await expect(
      editor
        .getByRole("button", { name: /Signal flag/ })
        .locator("img.item-art"),
    ).toBeVisible();
    await expect(
      editor.getByRole("button", { name: /Signal flag/ }),
    ).toContainText("Scene · The lighthouse");
    const flagCard = editor.getByRole("button", { name: /Signal flag/ });
    await expect(flagCard).toContainText("Search the stairs");
    await flagCard.getByRole("img", { name: "Given on success" }).hover();
    await expect(
      editor.getByRole("tooltip", { name: "Given on success" }),
    ).toBeVisible();
    await expect(
      editor.getByRole("button", { name: /Tower unlocked/ }),
    ).toContainText("Required · Search the stairs");
    await flagCard.click();
    const flagEditor = editor.getByRole("dialog", { name: "Edit item" });
    await flagEditor.getByLabel("Item name").fill("Draft flag");
    const reference = flagEditor.getByRole("button", {
      name: "Search the stairs",
    });
    await reference.click();
    await expect(actionEditor).toBeVisible();
    await editor.keyboard.press("Escape");
    await expect(reference).toBeFocused();
    await expect(flagEditor.getByLabel("Item name")).toHaveValue("Draft flag");
    await flagEditor.getByRole("button", { name: "Cancel" }).click();
    await click(editor, "Discard changes");
    await editor.getByRole("tab", { name: "Story Map" }).click();
    for (let i = 0; i < 6; i++) await click(editor, "Undo");
    await click(editor, "Edit scene");
    await actionCard.click();
    await expect(reward).toHaveValue("lens");
    await expect(actionEditor.locator(".image-preview")).toHaveCount(0);
    await expect(requirement).toHaveValue("");
    await expect(
      reward
        .locator("option")
        .filter({ hasText: /Signal flag|Tower unlocked/ }),
    ).toHaveCount(0);
    await actionEditor.getByRole("button", { name: "Done" }).click();
    const hero = sceneEditor.locator(".scene-hero");
    await expect(hero.locator(".add-image")).toBeVisible();
    await hero.getByLabel("Scene image").setInputFiles(picture);
    await expect(hero.locator(".image-preview")).toBeVisible();
    await expect(hero.locator(".add-image")).toHaveCount(0);
    await expect(
      hero.getByRole("button", { name: "Replace image" }),
    ).toBeVisible();
    await expect(
      hero.getByRole("button", { name: "Remove image" }),
    ).toBeVisible();
    await sceneEditor
      .getByRole("button", { name: "Done", exact: true })
      .click();
    await expect(inspector.locator(".scene-art")).toBeVisible();
    await click(editor, "Undo");
    await expect(inspector.locator(".scene-art")).toHaveCount(0);
    await pins.first().hover();
    const handle = pins.first().locator('[data-side="bottom"]');
    await expect(handle).toBeVisible();
    await handle.dragTo(pins.last());
    await expect(inspector.getByRole("listitem").last()).toContainText(
      "Go to Cliff path",
    );
    await expect(pins.first()).toHaveCSS("left", "122px");
    await click(editor, "Undo");
    await expect(
      inspector.getByText("Go to Cliff path", { exact: false }),
    ).toHaveCount(0);
    await click(editor, "Connect route");
    await pins.last().click();
    await expect(inspector.getByRole("listitem").last()).toContainText(
      "Go to Cliff path",
    );
    await pins.last().click();
    await click(editor, "Connect route");
    await pins.first().click();
    const detail = editor.getByRole("complementary", {
      name: "Selected route",
    });
    const outward = atlas.getByRole("button", {
      name: /Route from The lighthouse to Cliff path/,
    });
    const back = atlas.getByRole("button", {
      name: /Route from Cliff path to The lighthouse/,
    });
    for (const [arrow, label] of [
      [outward, "Go to Cliff path"],
      [back, "Go to The lighthouse"],
    ] as const) {
      const point = await arrow.locator(".story-route-line").evaluate((el) => {
        const path = el as SVGPathElement;
        const p = path.getPointAtLength(path.getTotalLength() * 0.6);
        const screen = p.matrixTransform(path.getScreenCTM()!);
        return { x: screen.x, y: screen.y };
      });
      await editor.mouse.move(point.x, point.y);
      const hint = editor.getByRole("tooltip").filter({ hasText: label });
      await expect(hint).toContainText("No requirements");
      await editor.mouse.click(point.x, point.y);
      await expect(hint).toBeHidden();
      await expect(arrow).toHaveAttribute("aria-pressed", "true");
      await expect(detail.getByLabel("Route label")).toHaveValue(label);
    }
    await editor.mouse.move(0, 0);
    const beacon = atlas.getByRole("button", {
      name: /Route from .*Light the beacon/,
    });
    await beacon.press("Tab");
    await editor.keyboard.press("Shift+Tab");
    const required = editor
      .getByRole("tooltip")
      .filter({ hasText: "Light the beacon" });
    await expect(required).toContainText("Requires Spare lens");
    await editor.keyboard.press("Escape");
    await expect(required).toBeHidden();
    await outward.press("Enter");
    await detail.getByLabel("Route label").fill("Take the path");
    await expect(outward).toHaveAccessibleName(/Take the path/);
    // Label, two routes, scene text, scene name, custom object, placed scene.
    for (let i = 0; i < 7; i++) await click(editor, "Undo");
    await expect(pins).toHaveCount(3);
    await click(editor, "Fog of War");
    await click(editor, "New region");
    for (const [x, y] of [
      [15, 15],
      [210, 15],
      [210, 220],
      [15, 220],
    ])
      await atlas.click({ position: { x, y } });
    await click(editor, "Finish region");
    await editor.getByLabel("Region name").fill("Harbour");
    await click(editor, "New region");
    for (const [x, y] of [
      [215, 15],
      [425, 15],
      [425, 220],
      [215, 220],
    ])
      await atlas.click({ position: { x, y } });
    await click(editor, "Finish region");
    const regionName = editor.getByLabel("Region name");
    await regionName.fill("Docks");
    await editor
      .getByRole("combobox", { name: "Reveal" })
      .selectOption("manual");
    const numbers = atlas.locator(".fog-number");
    await expect(numbers).toHaveText(["1", "2"]);
    await expect(numbers.last()).toHaveAttribute("aria-pressed", "true");
    await atlas.click({ position: { x: 112, y: 116 } });
    await expect(regionName).toHaveValue("Harbour");
    await expect(numbers.first()).toHaveAttribute("aria-pressed", "true");
    await numbers.last().click();
    await expect(regionName).toHaveValue("Docks");
    await expect(editor.getByRole("combobox", { name: "Reveal" })).toHaveValue(
      "manual",
    );
    await numbers.first().press("Enter");
    await expect(regionName).toHaveValue("Harbour");
    await atlas.click({ position: { x: 300, y: 95 } });
    await expect(regionName).toHaveValue("Docks");
    await click(editor, "Delete region");
    await expect(regionName).toHaveValue("Harbour");
    const corners = atlas.locator(".fog-vertex");
    await click(editor, "Redraw");
    await expect(corners).toHaveCount(4);
    await atlas.click({ position: { x: 115, y: 15 } });
    await expect(corners.nth(1)).toHaveCSS("left", "115px");
    await corners.nth(1).press("Delete");
    await expect(corners).toHaveCount(4);
    await click(editor, "Cancel");
    await click(editor, "Zoom out");
    const initialCorner = await corners.nth(2).evaluate((el) => ({
      x: parseFloat(el.style.left),
      y: parseFloat(el.style.top),
    }));
    const handleBox = (await corners.nth(2).boundingBox())!;
    const cx = handleBox.x + handleBox.width / 2,
      cy = handleBox.y + handleBox.height / 2;
    await editor.mouse.move(cx, cy);
    await editor.mouse.down();
    await editor.mouse.move(cx + 40, cy + 8, { steps: 5 });
    await editor.mouse.up();
    await expect(corners.nth(2)).toHaveCSS("left", `${initialCorner.x + 50}px`);
    await expect(corners.nth(2)).toHaveCSS("top", `${initialCorner.y + 10}px`);
    await click(editor, "Delete corner");
    await expect(corners).toHaveCount(3);
    await click(editor, "Undo");
    await click(editor, "Finish region");
    await click(editor, "Redraw");
    await expect(corners.nth(2)).toHaveCSS("left", `${initialCorner.x + 50}px`);
    await click(editor, "Cancel");
    await expect(editor.getByLabel("Region name")).toHaveValue("Harbour");
    await click(editor, "Preview as player");
    await expect(atlas.locator("text")).toHaveText("The lighthouse");
    await click(editor, "Done");
    await click(editor, "Host privately");
    await click(editor, "Create room");
    await expect(editor.getByTestId("invite")).toBeVisible();
    const explorer = await browser.newPage();
    try {
      await explorer.goto("/");
      await explorer.getByRole("tab", { name: "Join" }).click();
      await explorer
        .getByLabel("Room code")
        .fill(await editor.getByTestId("invite").innerText());
      await click(explorer, "Join room");
      await click(explorer, "Randomize");
      await click(explorer, "Ready up");
      await click(editor, "Start adventure");
      await click(editor, "Journey");
      await openTab(explorer, "Journey");
      const visibleMap = explorer.locator(".live-atlas-frame svg");
      await expect(visibleMap.locator("text")).toHaveText("The lighthouse");
      await expect(
        explorer.getByRole("button", { name: "Conceal Harbour" }),
      ).toHaveCount(0);
      await click(editor, "Conceal Harbour");
      await expect(visibleMap.locator("text")).toHaveCount(0);
      await click(editor, "Reveal Harbour");
      await expect(visibleMap.locator("text")).toHaveText("The lighthouse");
    } finally {
      await explorer.close();
    }
    // Disconnect the dev reload socket before restarting. Keep profile storage.
    for (const page of [old, recent, editor]) await page.goto("about:blank");
    await stop();
    stop = await boot(baseURL!);
    for (const [page, title, min] of [
      [old, tower.title, 2],
      [recent, updated.title, 3],
    ] as const) {
      await page.goto("/");
      await page.getByRole("tab", { name: "Host" }).click();
      await expect(
        page.getByRole("radio", { name: tower.title }),
      ).toBeVisible();
      await page.getByRole("tab", { name: "Resume" }).click();
      await click(page, "Resume last room");
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(
        page.getByText(min + " more players need to join", { exact: false }),
      ).toBeVisible();
    }
  } finally {
    await owner.end();
    await Promise.all([editor, old, recent].map((page) => page.close()));
    await stop();
  }
});

test("party members recover a pending crossing job after restart", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150000);
  const pages = await Promise.all(
    Array.from({ length: 4 }, () => browser.newPage()),
  );
  const [dm, ...guests] = pages;
  const leader = guests[0];
  let stop = await boot(baseURL!);
  try {
    for (const page of pages) {
      page.setDefaultTimeout(15000);
      await page.goto("/");
    }
    await hostRoom(dm, story.title);

    const invite = await dm.getByTestId("invite").innerText();
    for (const guest of guests) {
      await guest.getByRole("tab", { name: "Join" }).click();
      await guest.getByLabel("Room code").fill(invite);
      await click(guest, "Join room");
      await expect(guest.getByLabel("Hero name")).toBeVisible();
    }
    await expect(
      dm.getByRole("button", { name: "Start adventure" }),
    ).toBeDisabled();
    for (const [i, guest] of guests.entries()) {
      await guest.getByLabel("Hero name").fill("River " + i);
      await click(guest, "Next");
      await click(guest, story.heroes[i].name + " ·");
      await click(guest, "Next");
      await click(guest, "Next");
      await click(guest, "Ready up");
      await expect(
        guest.getByRole("button", { name: "Change hero" }),
      ).toBeVisible();
    }
    await expect(dm.getByText(/3 of 3 ready/)).toBeVisible();
    await click(dm, "Start adventure");
    // The lead and the other players each get their own next step.
    const turn = (page: Page) => page.locator(".turn-panel");
    await expect(turn(leader)).toContainText(
      "Your turn: choose what the party tries",
      { timeout: 12000 },
    );
    await expect(leader.getByText(/^Current goal$/)).toBeVisible();
    for (const guest of guests.filter((page) => page !== leader)) {
      await expect(turn(guest)).toContainText("is choosing a move", {
        timeout: 12000,
      });
      await expect(
        turn(guest).getByRole("button", { name: "Take the lead" }),
      ).toBeVisible();
      await expect(guest.locator("[data-propose]")).toHaveCount(0);
    }
    await expect(dm.locator(".turn-panel")).toHaveCount(0);
    const confirm = async (name: string) => {
      await propose(leader, name);
      await click(dm, "Confirm proposal");
      await expect(dm.getByText(/Awaiting confirmation/)).toHaveCount(0);
    };
    await confirm("Promise to find");
    await click(dm, "Climb to the belfry");
    await confirm("Borrow the rope");
    await click(dm, "Follow the mill road");
    await confirm("Rig the borrowed rope");
    await propose(leader, "Plot a safe path");
    await expect(dm.getByText(/Awaiting confirmation/)).toBeVisible();
    await click(dm, "Pause game");
    await expect(dm.getByText("Game paused")).toBeVisible();
    for (const page of pages) await page.goto("about:blank");
    await stop();
    stop = await boot(baseURL!);
    for (const page of pages) {
      await page.goto("/");
      await page.getByRole("tab", { name: "Resume" }).click();
      await click(page, "Resume last room");
      await expect(page.getByText("Game paused")).toBeVisible();
    }
    await click(dm, "Resume game");
    await expect(
      dm.getByText("Progress 1/5 · Setbacks 0/3", { exact: true }),
    ).toBeVisible();
    await expect(leader.getByText(/Awaiting confirmation/)).toBeVisible();
    const pending = dm.waitForRequest("**/commands");
    await click(dm, "Confirm proposal");
    for (const page of pages) {
      const roll = page.getByRole("dialog", { name: /is rolling/ });
      await expect(roll).toContainText("d20", { timeout: 12000 });
      await roll.getByRole("button", { name: "Close" }).click();
    }
    await dm.getByRole("tab", { name: "Player view" }).click();
    await expect(dm.getByRole("status")).toContainText("d20");
    const result = await dm.getByRole("status").innerText();
    expect((await (await post(await pending)).json()).replayed).toBe(true);
    await click(dm, "Refresh room");
    for (const guest of guests)
      await expect(guest.getByRole("status")).toHaveText(result, {
        useInnerText: true,
      });
    const trail = await openTab(leader, "Log");
    await expect(trail.getByText(/Plot a safe path/)).toHaveCount(1);
    await expect(trail.getByText(/Gained rope/)).toBeVisible();
    await expect(trail.getByText(/Sun up and Moon down/)).toHaveCount(0);
  } finally {
    await Promise.all(pages.map((p) => p.close()));
    await stop();
  }
});

// Exercise client-side navigation independently of staff grants and persistent drafts.
test("Workshop guards creation and flushes edits before leaving", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(90000);
  const stop = await boot(baseURL!, "/adventures/new");
  try {
    const id = crypto.randomUUID();
    const sharedArt = [crypto.randomUUID(), crypto.randomUUID()];
    let previewState: ReturnType<typeof project>;
    let creates = 0,
      saves = 0;
    let draft: import("../../src/contracts/adventure").Draft;
    let failure = 503;
    let checkFailure = 0;
    await page.route("**/auth/v1/**", (route) =>
      route.fulfill({
        json: {
          access_token: "fixture",
          refresh_token: "fixture",
          expires_in: 3600,
          user: { id },
        },
      }),
    );
    await page.route("**/api/v1/workshop", async (route) => {
      const request = route.request().postDataJSON();
      switch (request.op) {
        case "check":
          if (checkFailure)
            return route.fulfill({
              status: checkFailure,
              json: {
                message: "Try again.",
                issues:
                  checkFailure === 422
                    ? readinessIssues(draft, "Invalid adventure")
                    : undefined,
              },
            });
          return route.fulfill({ json: { valid: true } });
        case "create":
          creates++;
          draft = request.draft;
          draft.scenes[0].image = crypto.randomUUID();
          return route.fulfill({ json: { id } });
        case "mapPreview": {
          if (request.body) {
            if (request.body.type === "moveMapPiece") {
              const hero = previewState.sceneMap!.pieces.find((p) => p.mine)!;
              hero.x = request.body.x;
              hero.y = request.body.y;
              return route.fulfill({ json: previewState });
            }
            expect(request.body.type).toBe("propose");
            const rollSeq = previewState.observedSeq;
            previewState.observedSeq = String(Number(rollSeq) + 2);
            if (request.body.action === "action0") {
              previewState.pack = ["Metal_Key"];
              previewState.itemDescriptions = {
                Metal_Key: {
                  description: "A **brass key** with a notched bow.",
                },
              };
              previewState.itemImages = { Metal_Key: sharedArt[0] };
            } else {
              previewState.sceneMap!.pieces[0].discovery = {
                text: "**Key found**\n\n- Brass\n- Iron",
              };
            }
            return route.fulfill({
              json: {
                ...previewState,
                rollEntry:
                  request.body.action === "action0"
                    ? undefined
                    : {
                        actor: "Hero 1",
                        action: "Check latch",
                        place: "Inn",
                        result: "Perception · Success",
                        rolls: [
                          {
                            seq: rollSeq,
                            kind: "check",
                            dice: [{ sides: 20, value: 16 }],
                            passed: true,
                            dc: 12,
                            skill: "Perception",
                            text: "Key found",
                          },
                        ],
                      },
                result:
                  request.body.action === "action0"
                    ? "**Door opened**"
                    : "Perception · Success",
              },
            });
          }
          const scene = request.draft.scenes[0];
          scene.actions = [{ ...blankAction(), label: "Open door" }];
          scene.sceneMap.pieces = [
            {
              ...glyphAt("Chest", 7, 11, "gNearby"),
              inspect: {
                ...blankAction(),
                label: "Check latch",
                ability: "wis",
                skill: "Perception",
              },
            },
          ];
          const pkg = compile(request.draft, id, 1, "rehearsal");
          previewState = project(pkg, readyParty(pkg), "guest", 3);
          const chest = previewState.sceneMap!.pieces[0];
          chest.proposals![0].beforeImage = sharedArt[0];
          chest.itemPreview = {
            name: "Treasure",
            description: "The chest bears a silver seal.",
            image: sharedArt[1],
            canCollect: false,
          };
          return route.fulfill({ json: previewState });
        }
        case "preview":
          compile(draft, id, request.revision, "rehearsal");
          return route.fulfill({ json: { valid: true } });
        case "summary":
          return route.fulfill({ json: { title: draft.title, revision: 2 } });
        case "play": {
          if (request.body.atlas)
            return route.fulfill({
              path: "src/app/adventures/valley.svg",
              contentType: "image/svg+xml",
            });
          const role = request.body.switchTo ?? "guest";
          const layout = layoutFor(draft);
          const atlas = atlasView(
            layout,
            arrive(layout.regions, draft.entry, false),
            [draft.entry],
            role === "dm",
          );
          const campaign = compile(draft, id, request.revision, "rehearsal");
          return route.fulfill({
            json: {
              atlas,
              view: {
                ...project(campaign, readyParty(campaign), role, 3),
                ...(role === "dm" && {
                  pending: {
                    id: "search",
                    proposalId: crypto.randomUUID(),
                    label: "Search behind the front desk",
                    check: "Fighter · d20 + 1 · Need 12",
                  },
                  ruling: {
                    success: "You find a key in a hidden compartment.",
                    failure: "You see only a stool.",
                  },
                  note: "### Private scene notes\nThe key opens the cellar.",
                }),
              },
            },
          });
        }
        case "get":
          return route.fulfill({ json: { draft, revision: 1 } });
        case "save":
          saves++;
          if (failure)
            return route.fulfill({
              status: failure,
              json: failure === 409 ? null : { message: "Save unavailable" },
            });
          draft = request.draft;
          return route.fulfill({ json: { revision: 2 } });
        case "list":
          return route.fulfill({
            json: [
              {
                id,
                title: draft.title,
                revision: 2,
                count: 1,
                updated: "2026-01-01",
              },
            ],
          });
        default:
          throw Error("Unexpected Workshop command");
      }
    });
    await page.goto("/adventures/new");
    await page
      .getByLabel("Email", { exact: true })
      .fill("creator@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill("fixture-only");
    await click(page, "Sign in");
    const create = page.getByRole("button", { name: /Blank adventure/ });
    await create.evaluate((button) => {
      if (!(button instanceof HTMLButtonElement))
        throw Error("Expected create button");
      button.click();
      button.click();
    });
    const title = page.getByLabel("Title", { exact: true });
    await title.fill("Saved before leaving");
    await expect(page).toHaveTitle("Saved before leaving · Dungeon Party");
    expect(creates).toBe(1);
    await page.getByRole("link", { name: "My adventures" }).click();
    await expect(page.getByText(/Save unavailable/)).toBeVisible();
    await expect(title).toHaveValue("Saved before leaving");
    failure = 0;
    await click(page, "Retry");
    await expect(
      page.getByRole("link", { name: /Saved before leaving/ }),
    ).toBeVisible();
    expect(saves).toBe(2);
    await expect(page).toHaveTitle("My adventures · Dungeon Party");
    const ready = page.getByRole("dialog", {
      name: "Ready to host",
      exact: true,
    });
    await click(page, "Check readiness");
    await expect(ready).toContainText("Rehearse each route");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Check readiness" }),
    ).toBeFocused();
    const more = page.getByRole("button", { name: /More actions for/ });
    await expect(page.getByRole("button", { name: "Archive" })).toBeHidden();
    await more.click();
    await page.getByRole("button", { name: "Archive" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Archive this");
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await more.click();
    await more.click();
    await expect(page.getByRole("button", { name: "Duplicate" })).toBeHidden();
    const report = page.getByRole("dialog", { name: "Not ready to host" });
    checkFailure = 422;
    await click(page, "Check readiness");
    await expect(report.getByRole("listitem")).toHaveCount(2);
    await report.getByRole("button", { name: "Edit scene" }).first().click();
    const sceneEditor = page.getByRole("dialog", { name: /Edit scene/ });
    await expect(sceneEditor).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Overview" }).click();
    await expect(title).toHaveValue("Saved before leaving");
    checkFailure = 0;
    await click(page, "Check readiness");
    await expect(ready).toBeVisible();
    await ready.getByRole("button", { name: "Close" }).click();
    await expect(
      page.getByRole("button", { name: "Check readiness" }),
    ).toBeFocused();
    checkFailure = 503;
    await click(page, "Check readiness");
    await expect(
      page.getByRole("dialog", { name: "Could not check readiness" }),
    ).toContainText("Try again.");
    await page.keyboard.press("Escape");
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 720 });
    checkFailure = 422;
    const beforeCheck = page.url();
    await click(page, "Check readiness");
    await expect(report).toContainText("Add narration");
    await expect(report).toContainText("Add a route");
    await expect(page).toHaveURL(beforeCheck);
    expect(
      await report.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByText(/Add narration in Read aloud/)).toHaveCount(0);
    await expect(page).toHaveURL(beforeCheck);
    await page.setViewportSize(viewport);
    await click(page, "Check readiness");
    await report.getByRole("button", { name: "Edit scene" }).last().click();
    await expect(sceneEditor).toBeVisible();
    await expect(page.getByText(/Add narration in Read aloud/)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Overview" }).click();
    checkFailure = 0;
    failure = 409;
    await title.fill("Stale edit");
    await expect(page.getByText(/Not ready to host/)).toHaveCount(0);
    await expect(page.getByText(/newer version/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
    failure = 0;
    await click(page, "Load newer version");
    await click(page, "Discard edits and load");
    await expect(title).toHaveValue("Saved before leaving");
    await expect(page.getByText("✓ Saved")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Undo", exact: true }),
    ).toHaveAttribute("aria-disabled", "true");

    await expect(page.getByText(/Copy preview/)).toBeVisible();
    await page.getByRole("tab", { name: "Items & Facts" }).click();
    await expect(page.getByText(/Copy preview/)).toHaveCount(0);
    await expect(page.getByText("No items or facts yet.")).toBeVisible();
    const dialog = page.getByRole("dialog");
    await click(page, "Add item");
    await dialog.getByLabel("Item name").fill("Copper lamp");
    await dialog
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("A bright light");
    await dialog.getByRole("button", { name: "Add item" }).click();
    await click(page, "Add fact");
    await dialog.getByLabel("Fact name").fill("Door unlocked");
    await dialog.getByRole("button", { name: "Add fact" }).click();
    const filter = page.getByRole("combobox", { name: "Type" });
    const search = page.getByRole("searchbox");
    const lamp = page.getByRole("button", { name: /Copper lamp/ });
    const fact = page.getByRole("button", { name: /Door unlocked/ });
    await expect(fact).toContainText("Not used yet");
    await filter.selectOption("Facts");
    await expect(lamp).toHaveCount(0);
    await fact.click();
    await dialog.getByLabel("Fact name").fill("Copper lamp");
    await expect(
      dialog.getByRole("button", { name: "Save changes" }),
    ).toBeDisabled();
    const confirmation = page.getByRole("alertdialog");
    await page.keyboard.press("Escape");
    await expect(
      confirmation.getByRole("button", { name: "Keep editing" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(dialog.getByLabel("Fact name")).toHaveValue("Copper lamp");
    await page.keyboard.press("Escape");
    await click(page, "Discard changes");
    await expect(fact).toBeFocused();
    await search.fill("LIGHT");
    await expect(page.getByText(/No matches/)).toBeVisible();
    await filter.selectOption("Items");
    await expect(lamp).toBeVisible();
    await lamp.click();
    await dialog.getByLabel("Item name").fill("Silver lamp");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByRole("button", { name: /Silver lamp/ }),
    ).toBeVisible();
    await search.clear();
    await filter.selectOption("All");
    await fact.click();
    await dialog.getByRole("button", { name: "Remove fact" }).click();
    await expect(fact).toHaveCount(0);
    await click(page, "Undo");
    await expect(fact).toBeVisible();

    await expect.poll(() => draft.things.length).toBe(2);
    await page.getByRole("button", { name: /Silver lamp/ }).click();
    const params = () => new URL(page.url()).searchParams;
    const itemLink = "edititem|" + draft!.things[0].id;
    expect(params().get("modal1")).toBe(itemLink);
    const stacked = new URL(page.url());
    stacked.searchParams.set("modal2", "editscene|" + draft!.scenes[0].id);
    await page.goto(stacked.href);
    const parent = page.getByLabel("Item name");
    const nested = page.getByRole("dialog", {
      name: /^Edit scene ·/,
    });
    await expect(nested).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(parent).toHaveValue("Silver lamp");
    expect(params().get("modal1")).toBe(itemLink);
    expect(params().has("modal2")).toBe(false);
    await page.keyboard.press("Escape");
    await expect(parent).toBeHidden();

    const asset = Promise.withResolvers<void>();
    const artLoads: string[] = [];
    await page.route("**/api/v1/story-background/**", async (route) => {
      const key = route.request().url().split("/").at(-1)!;
      if (sharedArt.includes(key)) {
        artLoads.push(key);
        return route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="gold"/></svg>',
        });
      }
      await asset.promise;
      await route.fulfill({ status: 404 });
    });
    await page.getByRole("tab", { name: "Story Map" }).click();
    const art = page.locator(".scene-preview .scene-art");
    await expect(art).toBeVisible();
    const size = await art.boundingBox();
    asset.resolve();
    await expect(art).toHaveText("Image unavailable");
    expect(await art.boundingBox()).toEqual(size);
    await click(page, "Fog of War");
    await click(page, "New region");
    const fogMap = page.locator(".story-atlas");
    await fogMap.click({ position: { x: 60, y: 60 } });
    await fogMap.click({ position: { x: 180, y: 75 }, modifiers: ["Shift"] });
    const corner = fogMap.getByRole("button", { name: "Corner 2" });
    await expect(corner).toHaveCSS("top", "60px");
    await click(page, "Zoom out");
    const handle = (await corner.boundingBox())!;
    await page.mouse.move(
      handle.x + handle.width / 2,
      handle.y + handle.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      handle.x + handle.width / 2 - 16,
      handle.y + handle.height / 2 + 64,
    );
    await expect(corner).toHaveCSS("left", "160px");
    await page.keyboard.down("Shift");
    await expect(corner).toHaveCSS("left", "150px");
    await expect(corner).toHaveCSS("top", "150px");
    await page.keyboard.up("Shift");
    await expect(corner).toHaveCSS("top", "140px");
    await page.keyboard.down("Shift");
    await page.mouse.move(
      handle.x + handle.width / 2 - 16,
      handle.y + handle.height / 2 + 80,
    );
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await expect(corner).toHaveCSS("left", "160px");
    await expect(corner).toHaveCSS("top", "160px");
    await click(page, "Undo");
    await expect(corner).toHaveCSS("top", "60px");
    await click(page, "Redo");
    await expect(corner).toHaveCSS("top", "160px");
    await click(page, "Undo");
    await expect(corner).toHaveCSS("top", "60px");
    await click(page, "Cancel");
    await click(page, "Done");
    // Undo stays put across the adventure tabs and, in the scene, both tabs.
    const place = (area: Page | Locator) =>
      area.getByRole("button", { name: "Undo", exact: true }).boundingBox();
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 720 });
      await page.evaluate(() => scrollTo(0, 0));
      const spot = await place(page);
      for (const name of ["Overview", "Items & Facts", "Story Map"]) {
        await page.getByRole("tab", { name }).click();
        await page.evaluate(() => scrollTo(0, 0));
        expect(await place(page)).toEqual(spot);
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await click(page, "Full screen");
    await expect(
      page.locator(".story-editor").getByRole("button", { name: "Undo" }),
    ).toBeVisible();
    await click(page, "Exit full screen");
    await click(page, "Edit scene");
    const scene = page.getByRole("dialog", { name: /^Edit scene ·/ });
    await expect(
      scene.getByRole("heading", { name: /^Edit scene ·/ }),
    ).toBeFocused();
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      const title = scene.getByRole("heading", { name: /^Edit scene ·/ });
      const spots = [await place(scene), await title.boundingBox()];
      await scene.getByRole("tab", { name: "Scene map" }).click();
      expect([await place(scene), await title.boundingBox()]).toEqual(spots);
      await scene.getByRole("tab", { name: "Scene details" }).click();
    }
    await scene.getByRole("button", { name: /Add action/ }).click();
    const edit = page.getByRole("dialog", { name: "Edit action" });
    await expect(edit).toBeVisible();
    expect(params().get("modal2")).toBe(
      "editaction|" + draft!.scenes[0].id + "|0",
    );
    await edit.getByLabel("Player choice").fill("Find lamp");
    await edit
      .getByLabel("Give item or set fact")
      .selectOption({ label: "Silver lamp" });
    await page.goBack();
    await expect(edit).toBeHidden();
    await expect(scene).toBeVisible();
    await page.goForward();
    await expect(edit).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(edit).toBeHidden();
    await expect(scene).toBeVisible();
    const card = scene.locator(".entry-card").first();
    await card.click();
    await page.keyboard.press("Escape");
    await expect(card).toBeFocused();
    const entries = scene.locator(".entry-card");
    const undo = scene.getByRole("button", { name: "Undo", exact: true });
    await scene.getByRole("button", { name: /Add route/ }).click();
    await page
      .getByRole("dialog", { name: "Edit route" })
      .getByRole("button", { name: "Done" })
      .click();
    await expect(entries).toHaveCount(1);
    await expect(
      scene.getByRole("button", { name: /Add route/ }),
    ).toBeFocused();
    await card.click();
    await click(page, "Remove action");
    await expect(entries).toHaveCount(0);
    await expect(scene.getByText(/Action removed/)).toBeVisible();
    await undo.click();
    await expect(card).toContainText("Find lamp");
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Items & Facts" }).click();
    await page.getByRole("button", { name: /Silver lamp/ }).click();
    await parent.fill("Unsaved name");
    await page.locator(".reference-scene h4 button").click();
    await expect(scene).toBeVisible();
    expect(params().get("modal1")).toBe(itemLink);
    expect(params().get("modal2")).toBe("editscene|" + draft!.scenes[0].id);
    await page.goBack();
    await expect(parent).toHaveValue("Unsaved name");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await click(page, "Discard changes");
    await page.getByRole("tab", { name: "Story Map" }).click();
    await click(page, "Edit scene");
    await scene.getByRole("tab", { name: "Scene map", exact: true }).click();
    const layers = scene.getByRole("tablist", { name: "Paint layer" });
    const landscape = layers.getByRole("tab", { name: "Landscape" });
    const structures = layers.getByRole("tab", { name: "Structures" });
    const tools = scene.getByRole("group", { name: "Map tools", exact: true });
    await expect(tools.getByRole("button")).toHaveCount(13);
    const turn = tools.getByRole("group", { name: "Rotate object" });
    await expect(
      turn.getByRole("button", { name: "Rotate right" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(
      tools.getByRole("group", { name: "Zoom" }).getByRole("button"),
    ).toHaveCount(3);
    await expect(tools.getByRole("button").nth(1)).toHaveAccessibleName(
      "Select",
    );
    await expect(tools.getByRole("button").nth(2)).toHaveAccessibleName("Pan");
    const grip = tools.getByRole("button", { name: "Move toolbar" });
    const home = (await tools.boundingBox())!;
    const held = (await grip.boundingBox())!;
    await page.mouse.move(held.x + 20, held.y + 10);
    await page.mouse.down();
    await page.mouse.move(held.x + 320, held.y - 10, { steps: 4 });
    await page.mouse.up();
    const moved = (await tools.boundingBox())!;
    expect(moved.x).toBeCloseTo(home.x + 300, 0);
    expect(moved.y).toBeCloseTo(home.y - 20, 0);
    await page.reload();
    await expect(tools).toBeVisible();
    await expect
      .poll(async () => (await tools.boundingBox())!.x)
      .toBeCloseTo(moved.x, 0);
    await grip.press("ArrowRight");
    expect((await tools.boundingBox())!.x).toBeCloseTo(moved.x + 16, 0);
    // The edges of the map and its top row of controls stop it.
    await grip.hover();
    await page.mouse.down();
    await page.mouse.move(2, 2);
    await page.mouse.up();
    const stage = (await scene.locator(".map-stage").boundingBox())!;
    expect((await tools.boundingBox())!.x).toBeCloseTo(stage.x + 10, 0);
    expect((await tools.boundingBox())!.y).toBeCloseTo(stage.y + 58, 0);
    await grip.click({ trial: true });
    await grip.press("Home");
    expect(await tools.boundingBox()).toEqual(home);
    const paint = tools
      .getByRole("group", { name: "Painting tools" })
      .getByRole("button");
    for (const [i, name] of ["Brush", "Erase", "Fill", "Rectangle"].entries())
      await expect(paint.nth(i)).toHaveAccessibleName(name);
    await expect(landscape).toHaveAttribute("aria-selected", "true");
    await structures.click();
    await expect(structures).toHaveAttribute("aria-selected", "true");
    await expect(
      scene.getByRole("button", { name: "Brush", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await scene.getByRole("button", { name: "Fence", exact: true }).click();
    const trigger = scene.getByRole("button", { name: "Preview as player" });
    await trigger.click();
    const mapPreview = page.getByRole("dialog", { name: "Player preview" });
    const gridPreview = mapPreview.getByRole("application");
    await expect(gridPreview).toBeVisible();
    await expect(
      mapPreview.getByRole("button", { name: "Coordinates" }),
    ).toHaveCount(0);
    const origin = await gridPreview.boundingBox();
    const sidebar = mapPreview.locator(".play-sidebar");
    expect((await sidebar.boundingBox())!.x).toBeGreaterThan(
      origin!.x + origin!.width,
    );
    await expect.poll(() => artLoads.length).toBe(2);
    await expect(sidebar.locator("img.map-item-art")).toHaveCount(1);
    await expect(sidebar).toContainText("Treasure");
    await expect(
      sidebar.getByText("The chest bears a silver seal.", { exact: true }),
    ).toHaveCount(1);
    await expect(mapPreview).not.toContainText("A seam runs around");
    await gridPreview.locator('[data-piece="gNearby"]').hover();
    await expect(mapPreview.getByRole("tooltip")).toContainText(
      "The chest bears a silver seal.",
    );
    const selectedTool = mapPreview.getByRole("button", {
      name: "Select",
      exact: true,
    });
    expect(
      await selectedTool.evaluate(
        (el) => getComputedStyle(el, "::before").content,
      ),
    ).toBe("none");
    await sidebar
      .getByRole("button", { name: /Inspect · Check latch/ })
      .click();
    const previewRoll = page.getByRole("dialog", { name: /is rolling/ });
    await expect(previewRoll).toContainText("Check latch");
    await expect(previewRoll).toContainText("Success!");
    await page.keyboard.press("Escape");
    await expect(previewRoll).toBeHidden();
    await expect(gridPreview).toBeVisible();
    await expect(sidebar.getByRole("status")).toHaveText(
      "Perception · Success",
    );
    await expect(
      sidebar.locator(".map-discovery .rich-text strong"),
    ).toHaveText("Key found");
    await expect(sidebar.locator(".map-discovery li")).toHaveCount(2);
    await expect(sidebar.locator("img.map-item-art")).toHaveCount(1);
    expect(artLoads).toHaveLength(2);
    await sidebar.getByRole("button", { name: /Open door/ }).click();
    await expect(sidebar.getByRole("status").locator("strong")).toHaveText(
      "Door opened",
    );
    const found = sidebar.getByRole("region", { name: "Item found" });
    await expect(found).toContainText("Metal Key");
    await expect(found.locator(".rich-text strong")).toHaveText("brass key");
    await expect(found.locator("img.item-art")).toBeVisible();
    await expect(sidebar).not.toContainText("Metal_Key");
    await gridPreview.press("ArrowLeft");
    await gridPreview.press("Enter");
    await expect(found).toHaveCount(0);
    const carried = sidebar.getByRole("region", { name: "Party inventory" });
    await carried.getByText("Metal Key").click();
    await expect(carried.locator(".rich-text strong")).toBeVisible();
    expect((await gridPreview.boundingBox())!.y).toBe(origin!.y);
    await expect(mapPreview.getByRole("tablist")).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 560 });
    const zoomText = await page.addStyleTag({
      content: "html { font-size: 200% }",
    });
    await expect(
      mapPreview.getByRole("button", { name: "Close" }),
    ).toBeInViewport({ ratio: 1 });
    expect(
      await mapPreview
        .locator(".modal-body")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await zoomText.evaluate((el) => el.parentNode?.removeChild(el));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.keyboard.press("Escape");
    await expect(mapPreview).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(structures).toHaveAttribute("aria-selected", "true");
    await landscape.click();
    await expect(landscape).toHaveAttribute("aria-selected", "true");
    await scene.getByRole("button", { name: "Water", exact: true }).click();
    await scene.getByRole("button", { name: "Fill", exact: true }).click();
    await landscape.press("ArrowRight");
    await expect(structures).toBeFocused();
    await expect(
      scene.getByRole("button", { name: "Fence", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await landscape.click();
    await expect(
      scene.getByRole("button", { name: "Fill", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      scene.getByRole("button", { name: "Water", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    const objectsTab = layers.getByRole("tab", {
      name: "Objects",
      exact: true,
    });
    const recents = scene.getByRole("tabpanel", {
      name: "Objects",
      exact: true,
    });
    const browse = recents.getByRole("button", { name: "Browse objects" });
    await objectsTab.click();
    const library = page.getByRole("dialog", { name: "All objects" });
    const grid = page.getByRole("application", { name: /Scene grid/ });
    await browse.click();
    await expect(library).toBeVisible();
    await expect(library.locator(".modal-heading h2")).toHaveText(
      "All objects",
    );
    await page.keyboard.press("Escape");
    await expect(library).toBeHidden();
    await expect(browse).toBeFocused();
    await browse.click();
    await page.setViewportSize({ width: 320, height: 560 });
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    const body = library.locator(".modal-body");
    await body.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(
      await body.evaluate(
        (el) => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth,
      ),
    ).toBe(true);
    await expect(library.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await expect(library.getByRole("button", { name: "Close" })).toBeInViewport(
      { ratio: 1 },
    );
    await library.getByRole("button", { name: "Close" }).click();
    await expect(browse).toBeFocused();
    await objectsTab.click();
    await expect(recents.getByRole("button")).toHaveCount(7);
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Tree",
    );
    await expect(recents.getByRole("button").nth(5)).toHaveAccessibleName(
      "Double Door",
    );
    await browse.click();
    await library.getByRole("button", { name: "Door", exact: true }).click();
    await expect(grid).toBeFocused();
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Door",
    );
    await expect(recents.getByRole("button").last()).toHaveAccessibleName(
      "Browse objects",
    );
    await grid.press("Escape");
    await browse.click();
    const custom = library.getByRole("button", { name: "Custom", exact: true });
    await expect(
      library
        .getByRole("group", { name: "Map objects" })
        .getByRole("button")
        .first(),
    ).toHaveAccessibleName("Custom");
    await custom.click();
    const form = page.getByRole("dialog", { name: "New custom object" });
    await expect(form.getByLabel("Object name")).toBeFocused();
    await expect(form.getByRole("tooltip")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(custom).toBeFocused();
    await custom.click();
    const imageId = crypto.randomUUID();
    const { default: sharp } = await import("sharp");
    const png = await sharp({
      create: { width: 24, height: 24, channels: 4, background: "#5795b380" },
    })
      .png()
      .toBuffer();
    await page.route("**/api/v1/story-background/" + id, (route) =>
      route.fulfill({ json: { id: imageId } }),
    );
    const artwork = Promise.withResolvers<void>();
    await page.route(
      "**/api/v1/story-background/" + id + "/" + imageId,
      async (route) => {
        await artwork.promise;
        await route.fulfill({ contentType: "image/png", body: png });
      },
    );
    await form
      .getByLabel("Custom object image")
      .setInputFiles({ name: "star.png", mimeType: "image/png", buffer: png });
    await form.getByLabel("Symbol").fill("★");
    await expect(
      form.getByRole("button", { name: "Remove image" }),
    ).toBeVisible();
    await expect(form.locator(".piece-art-preview text")).toHaveCount(0);
    artwork.resolve();
    await expect(form.locator('image[href^="blob:"]')).toHaveCount(1);
    await expect(form.locator(".piece-art-preview text")).toHaveCount(0);
    await form.getByLabel("Object name").fill("Star");
    expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await form.getByRole("button", { name: "Create and place" }).click();
    await expect(grid).toBeFocused();
    await grid.press("Enter");
    await expect(grid.locator('image[href^="blob:"]')).toHaveCount(1);
    await expect(grid.locator("text").filter({ hasText: "★" })).toHaveCount(0);
    const inspector = scene.locator(".piece-panel .inspector");
    const glyph = inspector.getByLabel("Symbol");
    const objectName = inspector.getByLabel("Name", { exact: true });
    await expect(glyph).toHaveValue("★");
    await expect(objectName).toHaveValue("Star");
    const width = inspector.getByLabel("Width", { exact: true });
    const height = inspector.getByLabel("Height", { exact: true });
    for (const [left, right] of [
      [glyph, objectName],
      [width, height],
    ]) {
      const a = (await left.boundingBox())!,
        b = (await right.boundingBox())!;
      expect(a.y).toBe(b.y);
      expect(a.x + a.width).toBeLessThan(b.x);
    }
    await glyph.fill("xx");
    await expect(glyph).toHaveAttribute("aria-invalid", "true");
    await glyph.press("Escape");
    await expect(glyph).toHaveValue("★");
    await inspector
      .getByLabel("Linked item")
      .selectOption({ label: "Silver lamp" });
    const hint = inspector.locator(".map-item-link .map-hint");
    await expect(hint).toContainText("Players can see the item and its image");
    await inspector
      .getByRole("button", { name: "Public", exact: true })
      .click();
    await expect(hint).toContainText(
      "stay hidden on the map until this object is revealed",
    );
    await expect(hint).toContainText("can’t take it");
    await inspector.getByLabel("Collectible").check();
    await expect(hint).toContainText("wait until this object is revealed");
    await inspector.getByLabel("Collectible").uncheck();
    const fixedMarker = grid.locator(".fixed-piece-marker");
    await inspector
      .getByRole("button", { name: "Movable", exact: true })
      .click();
    await expect(fixedMarker).toHaveCount(1);
    const hiddenMarker = grid.locator(".hidden-piece-marker");
    await expect(hiddenMarker.locator("path")).toBeVisible();
    await grid.press("Escape");
    await browse.click();
    await library.getByRole("button", { name: "Edit Star" }).click();
    const editObject = page.getByRole("dialog", { name: "Edit custom object" });
    await expect(editObject.locator('image[href^="blob:"]')).toHaveCount(1);
    await editObject.getByRole("button", { name: "Remove image" }).click();
    await expect(editObject.locator(".piece-art-preview text")).toHaveText("★");
    await editObject.getByLabel("Object name").fill("Sun");
    await editObject.getByLabel("Symbol").fill("☀");
    await editObject.getByRole("button", { name: "Save changes" }).click();
    await expect(
      library.getByRole("button", { name: "Sun", exact: true }),
    ).toBeVisible();
    await expect.poll(() => draft.customObjects?.[0]?.name).toBe("Sun");
    await page.setViewportSize({ width: 1280, height: 800 });
    await library.getByRole("button", { name: "Edit Sun" }).click();
    await expect(editObject).toBeVisible();
    await page.reload();
    await expect(editObject.getByLabel("Object name")).toHaveValue("Sun");
    await editObject.getByLabel("Object name").press("Escape");
    await expect(editObject).toBeHidden();
    await expect(library).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(library).toBeHidden();
    await expect(
      scene.getByRole("tab", { name: "Scene map", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(hiddenMarker.locator("path")).toBeVisible();
    await grid.press("Enter");
    await inspector
      .getByRole("button", { name: "Secret", exact: true })
      .click();
    await expect(hiddenMarker).toHaveCount(0);
    await expect(fixedMarker).toHaveCount(1);
    await objectsTab.click();
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Sun",
    );
    await recents.getByRole("button", { name: "Door", exact: true }).click();
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Door",
    );
    await recents.getByRole("button", { name: "Sun", exact: true }).click();
    await expect(recents.getByRole("button")).toHaveCount(3);
    await expect(grid).toBeFocused();
    // A second custom piece at the same position must not bleed through the image.
    await grid.press("Enter");
    await expect(grid.locator('image[href^="blob:"]')).toHaveCount(1);
    await expect(grid.locator("circle")).toHaveCount(0);
    await expect(grid.locator("text").filter({ hasText: "☀" })).toHaveCount(0);
    await grid.press("ArrowRight");
    await grid.press("Enter");
    await expect(grid.locator("text").filter({ hasText: "☀" })).toHaveCount(1);
    await browse.click();
    await library.getByRole("button", { name: "Edit Sun" }).click();
    await editObject
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete object" })
      .click();
    await expect(custom).toBeFocused();
    await expect(
      library.getByRole("button", { name: "Sun", exact: true }),
    ).toHaveCount(0);
    await expect.poll(() => draft.customObjects).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(
      recents.getByRole("button", { name: "Sun", exact: true }),
    ).toHaveCount(0);
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Door",
    );
    const copies = draft!.scenes[0].sceneMap!.pieces.filter(
      (p) => p.sprite === "Custom",
    );
    expect(copies.map((p) => p.image)).toEqual([imageId, undefined, undefined]);
    expect(copies.map((p) => [p.name, p.symbol])).toEqual([
      ["Star", "★"],
      ["Sun", "☀"],
      ["Sun", "☀"],
    ]);
    expect(new Set(copies.map((p) => p.id)).size).toBe(3);
    for (const name of ["Tree", "Flowers", "House", "Chest", "Rock", "Fire"]) {
      await browse.click();
      await library.getByRole("button", { name, exact: true }).click();
    }
    await expect(recents.getByRole("button")).toHaveCount(7);
    await expect(recents.getByRole("button").first()).toHaveAccessibleName(
      "Fire",
    );
    await expect(
      recents.getByRole("button", { name: "Door", exact: true }),
    ).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 560 });
    await browse.scrollIntoViewIfNeeded();
    await expect(browse).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1280, height: 800 });
    await scene.getByRole("button", { name: "Done", exact: true }).click();
    await click(page, "Rehearse");
    await expect(page.getByText(/Draft rehearsal skips/)).toBeVisible();
    await page.getByRole("button", { name: /Saved before leaving/ }).click();
    await expect(page.getByRole("tab", { name: "GM view" })).toBeVisible();
    await openTab(page, "Journey");
    const expanded = page.locator(".live-atlas-frame svg");
    await expect(expanded.locator("title")).toHaveCount(1);
    const guestMap = expanded.locator("image");
    await expect(guestMap).toHaveAttribute("href", /^blob:/);
    const guestImage = await guestMap.getAttribute("href");
    await page.getByRole("tab", { name: "GM view" }).click();
    const thumbnail = page.locator(".journey-preview svg");
    const mapImage = thumbnail.locator("image");
    await expect(mapImage).toHaveAttribute("href", /^blob:/);
    await expect(mapImage).not.toHaveAttribute("href", guestImage!);
    await expect(thumbnail.locator("title")).toHaveCount(draft!.scenes.length);
    const gmImage = await mapImage.getAttribute("href");
    await click(page, "Journey");
    await expect(expanded.locator("image")).toHaveAttribute("href", gmImage!);
    await expect(expanded).toHaveAttribute(
      "viewBox",
      (await thumbnail.getAttribute("viewBox"))!,
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Confirm proposal" }).focus();
    const checkSpacing = async () => {
      const card = page.locator(".dm-ruling");
      await expect(
        card.getByRole("button", { name: "Confirm proposal" }),
      ).toBeFocused();
      const gaps = await card.evaluate((node) => {
        const bounds = node.getBoundingClientRect();
        const button = node
          .querySelector("[data-confirm]")!
          .getBoundingClientRect();
        return {
          above:
            button.top -
            node.querySelector("dd:last-child")!.getBoundingClientRect().bottom,
          below: bounds.bottom - button.bottom - 4, // Lower edge of the button shadow.
          notes:
            node.nextElementSibling!.getBoundingClientRect().top -
            bounds.bottom,
        };
      });
      expect(gaps.above).toBeGreaterThanOrEqual(16);
      expect(gaps.below).toBeGreaterThanOrEqual(16);
      expect(gaps.notes).toBeGreaterThanOrEqual(20);
    };
    await checkSpacing();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({ content: "html {font-size:200%}" });
    await checkSpacing();
    await page.getByRole("tab", { name: "Player view" }).click();
    await openTab(page, "Journey");
    await expect(expanded).toBeVisible();
    await expect(expanded.locator("title")).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await stop();
  }
});
