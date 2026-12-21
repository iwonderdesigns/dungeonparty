import postgres from "postgres";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { test, expect, type Page, type Request } from "@playwright/test";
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
      await click(dm, "I saved");
      expect((await post(await created)).status()).toBe(200);
      async function enter(page: Page, code: string) {
        await page.getByLabel("Invitation or private").fill(code);
        await click(page, "Join or reclaim");
        const saved = await page.getByTestId("secret").innerText();
        await click(page, "I saved");
        return saved;
      }
      const join = a.waitForRequest("**/api/v1/join");
      const [secret] = await Promise.all([enter(a, invite), enter(b, invite)]);
      await expect(dm.getByText(/2 guests/)).toBeVisible({ timeout: 12000 });
      if (process.env.REQUIRE_REALTIME === "1")
        await expect(dm.getByText(/guests · Live/)).toBeVisible({
          timeout: 10000,
        });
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
        await click(p, "Resume last");
        await expect(
          p.getByText("Party pack · " + pkg.items[0], { exact: true }),
        ).toBeVisible();
      }
      async function claim(page: Page) {
        await page.goto("/");
        const response = page.waitForResponse("**/recover");
        await page.getByLabel("Invitation or private").fill(secret);
        await click(page, "Join or reclaim");
        return { page, result: await response };
      }
      const claims = await Promise.all([claim(first), claim(second)]);
      expect(claims.map((c) => c.result.status()).sort()).toEqual([200, 404]);
      const { page: replacement, result } = claims.find((c) => c.result.ok())!;
      const rotated = await replacement.getByTestId("secret").innerText();
      expect(rotated !== secret).toBeTruthy();
      await click(replacement, "I saved");
      await expect(
        replacement.getByText("Party pack · " + pkg.items[0]),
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
      await expect(dm.getByText("Party pack · " + pkg.items[0])).toBeVisible();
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
