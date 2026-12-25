import { AsyncEntry } from "@napi-rs/keyring";
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { z } from "zod";
import { scopes, redirect } from "../src/mcp/client-config";
import { bridge } from "./mcp-bridge";

const origin = z
  .string()
  .regex(/^http:\/\/127\.0\.0\.1:\d+$/)
  .parse(process.env.APP_ORIGIN ?? "http://127.0.0.1:3000");
const store = new AsyncEntry("Dungeon Party Workshop", origin);
const session = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
});
async function exchange(params: Record<string, string>) {
  const res = await fetch(origin + "/oauth/token", {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      client_id: "codex",
      resource: origin + "/api/mcp",
      ...params,
    }),
  });
  if (!res.ok) throw Error("Connect with bun run mcp:login");
  const data = session.parse(await res.json());
  const value = { ...data, expires: Date.now() + data.expires_in * 1000 };
  await store.setPassword(JSON.stringify(value));
  return value.access_token;
}
async function login() {
  const state = randomBytes(32).toString("base64url"),
    verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: "codex",
    redirect_uri: redirect,
    scope: scopes.join(" "),
    resource: origin + "/api/mcp",
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  const url = origin + "/oauth/authorize?" + query;
  const code = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      const u = new URL(req.url ?? "/", redirect);
      if (
        req.headers.host !== new URL(redirect).host ||
        u.pathname !== "/callback" ||
        u.searchParams.get("state") !== state ||
        u.searchParams.get("iss") !== origin
      ) {
        res.writeHead(400).end();
        return;
      }
      const code = u.searchParams.get("code");
      res
        .writeHead(200, {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "Content-Type": "text/plain",
        })
        .end(
          code
            ? "Approval received. Return to the terminal."
            : "Connection declined.",
        );
      server.close();
      if (code) resolve(code);
      else reject(Error("Denied"));
    });
    const timer = setTimeout(() => {
      server.close();
      reject(Error("Timed out"));
    }, 180000);
    server.on("close", () => clearTimeout(timer));
    server.on("error", () => {
      clearTimeout(timer);
      reject(Error("Callback unavailable"));
    });
    server.listen(37129, "127.0.0.1", () => {
      console.error("Approve Dungeon Party in your browser.");
      const child = spawn(
        process.platform === "darwin"
          ? "open"
          : process.platform === "win32"
            ? "explorer.exe"
            : "xdg-open",
        [url],
        { stdio: "ignore" },
      );
      child.on("error", () => {
        server.close();
        reject(Error("Unable to open browser"));
      });
      child.unref();
    });
  });
  await exchange({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirect,
    code_verifier: verifier,
  });
  console.error("Dungeon Party connected.");
}
async function token() {
  const raw = await store.getPassword();
  if (!raw) throw Error("Connect with bun run mcp:login");
  const value = session.extend({ expires: z.number() }).parse(JSON.parse(raw));
  return value.expires > Date.now() + 60000
    ? value.access_token
    : exchange({
        grant_type: "refresh_token",
        refresh_token: value.refresh_token,
      });
}
try {
  if (process.argv[2] === "login") await login();
  else if (process.argv[2] === "logout") {
    await store.deleteCredential();
    console.error(
      "Removed local credentials. Revoke the grant under My adventures → Connected agents.",
    );
  } else await bridge(origin, token);
} catch {
  console.error(
    "Unable to connect. Check the Workshop, keyring and callback port, then run bun run mcp:login.",
  );
  process.exitCode = 1;
}
