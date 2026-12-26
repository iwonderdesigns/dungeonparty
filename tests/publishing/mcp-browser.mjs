import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

const origin = process.env.APP_ORIGIN;
assert.equal(origin, "http://127.0.0.1:3197");
if (
  await fetch(origin).then(
    () => true,
    () => false,
  )
)
  throw Error("Port 3197 in use");
const dev = spawn("bun", ["run", "dev", "--port", "3197"], {
  stdio: ["ignore", "ignore", "inherit"],
  detached: true,
});
let browser;
try {
  for (let i = 0; i < 120; i++) {
    if (
      await fetch(origin).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await sleep(250);
  }
  const metadata = await (
    await fetch(origin + "/.well-known/oauth-protected-resource/api/mcp")
  ).json();
  assert.equal(metadata.resource, origin + "/api/mcp");
  const verifier = randomBytes(32).toString("base64url");
  const redirect_uri = "http://127.0.0.1:37129/callback";
  const client_id = "codex";
  const params = new URLSearchParams({
    client_id,
    state: "test",
    redirect_uri,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    response_type: "code",
  });
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.route(redirect_uri + "**", (route) =>
    route.fulfill({ body: "Approved" }),
  );
  async function login(button) {
    await page.getByLabel("Email").fill("creator@example.com");
    await page.getByLabel("Password").fill("example-only");
    await page.getByRole("button", { name: button, exact: true }).click();
  }
  await page.goto(origin + "/oauth/authorize?" + params);
  await login("Sign in and allow");
  await page.waitForURL(redirect_uri + "**");
  const code = new URL(page.url()).searchParams.get("code");
  assert.ok(code);
  const res = await fetch(origin + "/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      redirect_uri,
      code,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  assert.equal(res.status, 200);
  const token = (await res.json()).access_token;
  const call = () =>
    fetch(origin + "/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer " + token,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
  assert.equal((await (await call()).json()).result.tools.length, 24);
  await page.goto(origin + "/adventures");
  await login("Sign in");
  const link = page.getByRole("link", { name: "Ice ferry" });
  await link.waitFor();
  assert.equal(
    await link.getAttribute("href"),
    "/adventures/" + process.argv[2] + "/edit",
  );
  await page.getByText("Connected agents", { exact: true }).click();
  await page
    .locator("details article")
    .filter({ hasText: origin })
    .getByRole("button", { name: "Revoke" })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Revoke access" })
    .click();
  await page
    .locator("details article")
    .filter({ hasText: origin })
    .waitFor({ state: "detached" });
  assert.equal((await call()).status, 401);
  await link.click();
  await page.locator("input[value='Ice ferry']").first().waitFor();
  console.log(
    "Browser OAuth, MCP discovery, Workshop opening and revocation passed",
  );
} finally {
  await browser?.close();
  if (dev.pid && dev.exitCode === null) process.kill(-dev.pid, "SIGTERM");
}
