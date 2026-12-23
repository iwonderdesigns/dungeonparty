import postgres from "postgres";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test, expect, type Page, type Request } from "@playwright/test";
import story from "../../campaigns/bellbringers.json";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";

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

async function boot(url: string) {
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
          return fetch(url).then(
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
      await click(dm, "Host · " + pkg.title);

      const invite = await dm.getByTestId("invite").innerText();
      expect((await post(await created)).status()).toBe(200);
      async function enter(page: Page, code: string) {
        await page.getByRole("tab", { name: "Join" }).click();
        await page.getByLabel("Campaign code").fill(code);
        await click(page, "Join campaign");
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
        a.getByText(/Local multiplayer|Guest · \d+ guests? ·/i),
      ).toHaveCount(0);
      if (process.env.REQUIRE_REALTIME === "1")
        await expect(
          dm.getByRole("button", { name: "Refresh room" }),
        ).toHaveAttribute("data-connection", "Live", { timeout: 10000 });
      await click(dm, "Start adventure");
      await expect(dm.getByText(/DM only/)).toBeVisible();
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
      await click(a, "Propose");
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
        await expect(
          p
            .getByRole("region", { name: "Party inventory" })
            .getByText(pkg.items[0], { exact: true }),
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
        replacement
          .getByRole("region", { name: "Party inventory" })
          .getByText(pkg.items[0]),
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
      await click(page, "Host · " + title);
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
    await editor.getByLabel("Minimum guests").fill("3");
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
    await expect(editor.getByText("✓ Saved")).toBeVisible();
    await editor.reload();
    await expect(editor.getByLabel("Title", { exact: true })).toHaveValue(
      "Private lighthouse",
    );
    await click(editor, "Host privately");
    await click(editor, "Host · Private lighthouse");
    await expect(editor.getByTestId("invite")).toBeVisible();
    // Disconnect the dev reload socket before restarting. Keep profile storage.
    for (const page of [old, recent, editor]) await page.goto("about:blank");
    await stop();
    stop = await boot(baseURL!);
    for (const [page, title, min] of [
      [old, tower.title, 2],
      [recent, updated.title, 3],
    ] as const) {
      await page.goto("/");
      await expect(
        page.getByRole("button", { name: "Host · " + tower.title }),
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
    await click(dm, "Host · " + story.title);

    const invite = await dm.getByTestId("invite").innerText();
    for (const guest of guests) {
      await guest.getByRole("tab", { name: "Join" }).click();
      await guest.getByLabel("Campaign code").fill(invite);
      await click(guest, "Join campaign");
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
    const confirm = async (name: string) => {
      await click(leader, "Propose · " + name);
      await click(dm, "Confirm proposal");
      await expect(dm.getByText(/Awaiting confirmation/)).toHaveCount(0);
    };
    await confirm("Promise to find");
    await click(dm, "Climb to the belfry");
    await confirm("Borrow the rope");
    await click(dm, "Follow the mill road");
    await confirm("Rig the borrowed rope");
    await click(leader, "Propose · Plot a safe path");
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
    await expect(dm.getByRole("status")).toContainText("d20");
    const result = await dm.getByRole("status").innerText();
    expect((await (await post(await pending)).json()).replayed).toBe(true);
    await click(dm, "Refresh room");
    for (const guest of guests)
      await expect(guest.getByRole("status")).toHaveText(result, {
        useInnerText: true,
      });
    await click(leader, "Action trail");
    const trail = leader.getByRole("dialog");
    await expect(trail.getByText(/Plot a safe path/)).toHaveCount(1);
    await expect(trail.getByText(/Gained rope/)).toBeVisible();
    await expect(trail.getByText(/Sun up and Moon down/)).toHaveCount(0);
  } finally {
    await Promise.all(pages.map((p) => p.close()));
    await stop();
  }
});
