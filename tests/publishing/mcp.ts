import { createServer } from "node:http";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { approve, exchange, context, registration } from "../../src/mcp/oauth";
import { POST } from "../../src/app/api/mcp/route";
import { POST as auth } from "../../src/app/oauth/[action]/route";
import { workshop } from "../../src/server/workshop";
import { catalog } from "../../src/mcp/tools";

export async function checkAgents(owner: string, other: string) {
  const assets = new Set<string>();
  const host = createServer(async (req, res) => {
    const user = {
      id: owner,
      email_confirmed_at: "2026-01-01",
      is_anonymous: false,
    };
    if (req.url?.startsWith("/auth/")) {
      res.setHeader("access-control-allow-origin", "*");
      res.setHeader("access-control-allow-headers", "*");
      res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
      if (req.method === "OPTIONS") {
        res.end();
        return;
      }
    }
    if (req.url?.startsWith("/auth/v1/token")) {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          access_token: "test",
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user,
        }),
      );
      return;
    }
    if (req.url?.startsWith("/storage/v1/object/")) {
      const id = req.url.split("/").at(-1)!;
      if (req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        if (bytes.toString("ascii", 8, 12) === "WEBP") assets.add(id);
      }
      res.writeHead(assets.has(id) ? 200 : 404, {
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify({ Key: id, Id: id }));
      return;
    }
    if (req.url === "/auth/v1/user") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(user));
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers))
      if (typeof v === "string") headers.set(k, v);
    const r = await POST(
      new Request(origin + "/api/mcp", {
        method: "POST",
        headers,
        body: Buffer.concat(chunks),
      }),
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  host.listen(0, "127.0.0.1");
  await once(host, "listening");
  const address = host.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  Object.assign(process.env, {
    NODE_ENV: "development",
    APP_ORIGIN: origin,
    ENABLE_LOCAL_ROOMS: "1",
    ENABLE_MCP: "1",
    NEXT_PUBLIC_SUPABASE_URL: origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
    MCP_SESSION_KEY: randomBytes(32).toString("hex"),
  });
  const client = new Client({ name: "local-test", version: "1" }),
    remote = new Client({ name: "http-test", version: "1" });
  try {
    async function grant(issuer: string) {
      const verifier = randomBytes(32).toString("base64url");
      const c = registration(issuer);
      const params = new URLSearchParams({
        response_type: "code",
        client_id: c.id,
        state: "test",
        redirect_uri: c.redirectUris[0],
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      });
      const url = new URL(
        await approve(issuer, params, {
          access_token: "test",
          refresh_token: "unused",
          expires_at: Date.now() / 1000 + 600,
        }),
      );
      const body = {
        grant_type: "authorization_code",
        client_id: c.id,
        redirect_uri: c.redirectUris[0],
        code: url.searchParams.get("code")!,
        code_verifier: verifier,
      };
      const tokens = await exchange(issuer, body);
      await assert.rejects(exchange(issuer, body));
      return tokens;
    }
    const first = await grant(origin);
    const fresh = await exchange(origin, {
      grant_type: "refresh_token",
      client_id: "codex",
      refresh_token: first.refresh_token,
    });
    await assert.rejects(context(origin, first.access_token));
    await assert.rejects(
      exchange(origin, {
        grant_type: "refresh_token",
        client_id: "codex",
        refresh_token: first.refresh_token,
      }),
    );
    const tunnel = "https://test.karim.cloud";
    process.env.MCP_TUNNEL_ORIGIN = tunnel;
    const chat = await grant(tunnel);
    await assert.rejects(context(origin, chat.access_token));
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["tests/publishing/stdio.ts"],
        env: {
          MCP_ARTWORK_DIR: resolve("public/maps"),
          TEST_ORIGIN: origin,
          TEST_AGENT: fresh.access_token,
        },
      }),
    );
    const local = (await client.listTools()).tools;
    assert.equal(local.length, catalog(true).length);
    for (const name of [
      "get_map_context",
      "analyze_scene_map",
      "preview_scene_map",
    ])
      assert.equal(
        local.find((t) => t.name === name)?.annotations?.readOnlyHint,
        true,
      );
    assert.ok(
      local.find((t) => t.name === "upload_artwork")?.inputSchema.properties
        ?.path,
    );
    const prompts = (await client.listPrompts()).prompts;
    for (const name of [
      "generate_scene_map",
      "generate_adventure_maps",
      "enhance_scene_map",
    ]) {
      assert.ok(prompts.some((p) => p.name === name));
      assert.match(
        JSON.stringify(await client.getPrompt({ name })),
        /preview_scene_map/,
      );
    }
    await remote.connect(
      new StreamableHTTPClientTransport(new URL(tunnel + "/api/mcp"), {
        fetch: async (url, init) => {
          const req = new Request(url, init);
          req.headers.set("host", "test.karim.cloud");
          req.headers.set("authorization", "Bearer " + chat.access_token);
          return POST(req);
        },
      }),
    );
    assert.equal(
      (await remote.listTools()).tools.length,
      catalog(false).length,
    );
    const creation = {
      name: "create_adventure",
      arguments: { title: "Ice ferry", requestId: crypto.randomUUID() },
    };
    const created = await client.callTool(creation);
    assert.deepEqual(
      (await client.callTool(creation)).structuredContent,
      created.structuredContent,
    );
    const { adventure, entry } = created.structuredContent as {
      adventure: string;
      entry: string;
    };
    assert.ok(adventure);
    const changes = [
      { op: "upsert_scene", scene: entry, read: "The ropes snap." },
      { op: "upsert_item", key: "rope", name: "Rope" },
      {
        op: "upsert_action",
        scene: entry,
        changes: { label: "Tie knots", effect: "rope", success: "Safe." },
      },
      {
        op: "upsert_route",
        scene: entry,
        to: "shore",
        label: "Cross",
        when: "rope",
      },
      { op: "upsert_route", scene: entry, to: "camp", label: "Camp" },
      {
        op: "upsert_scene",
        scene: "shore",
        name: "Shore",
        read: "You made it.",
        ending: true,
      },
      {
        op: "upsert_scene",
        scene: "camp",
        name: "Camp",
        read: "You rest.",
        ending: true,
      },
    ];
    const write = {
      name: "apply_changes",
      arguments: { adventure, revision: 1, changes },
    };
    const before = await client.callTool({
      ...write,
      arguments: { ...write.arguments, dryRun: true },
    });
    assert.equal(
      (before.structuredContent as { valid: boolean }).valid,
      true,
      JSON.stringify(before),
    );
    assert.equal(
      ((await client.callTool(write)).structuredContent as { revision: number })
        .revision,
      2,
    );
    assert.equal((await remote.callTool(write)).isError, true);
    assert.equal(
      (
        (
          await remote.callTool({
            name: "validate_adventure",
            arguments: { adventure },
          })
        ).structuredContent as { valid: boolean }
      ).valid,
      true,
    );
    const args = { adventure, scene: entry };
    const contextResult = await client.callTool({
      name: "get_map_context",
      arguments: args,
    });
    const details = contextResult.structuredContent as {
      title: string;
      neighbors: unknown[];
    };
    assert.equal(details.title, "Ice ferry");
    assert.equal(details.neighbors.length, 2);
    const proposed = {
      name: "preview_scene_map",
      arguments: {
        ...args,
        revision: 2,
        changes: [
          { op: "configure_scene_map", scene: entry, resetTo: "Blank" },
          {
            op: "paint_map",
            scene: entry,
            strokes: [{ tile: "Wall", x: 7, y: 12 }],
          },
          {
            op: "upsert_map_piece",
            scene: entry,
            piece: "gLamp",
            changes: { sprite: "Lamp", x: 4, y: 4 },
          },
        ],
      },
    };
    const rendered = await remote.callTool(proposed);
    assert.ok(
      Array.isArray(rendered.content) && rendered.content[1]?.type === "image",
      JSON.stringify(rendered.structuredContent),
    );
    type Report = { revision: number; analysis: { blockedStarts: string[] } };
    assert.deepEqual(
      (rendered.structuredContent as Report).analysis.blockedStarts,
      ["H1"],
    );
    for (const invalid of [{ revision: 1 }, { scene: "shore" }, { changes }]) {
      assert.equal(
        (
          await client.callTool({
            ...proposed,
            arguments: { ...proposed.arguments, ...invalid },
          })
        ).isError,
        true,
      );
    }
    const saved = await client.callTool({
      name: "analyze_scene_map",
      arguments: args,
    });
    const report = saved.structuredContent as Report;
    assert.equal(report.revision, 2);
    assert.deepEqual(report.analysis.blockedStarts, []);
    const story = await remote.callTool({
      name: "get_map",
      arguments: { adventure },
    });
    assert.ok(
      Array.isArray(story.content) && story.content[1]?.type === "image",
    );
    const map = await remote.callTool({
      name: "get_map",
      arguments: { adventure, scene: entry },
    });
    assert.ok(Array.isArray(map.content) && map.content[1]?.type === "image");
    await assert.rejects(workshop(other, { op: "get", id: adventure }), {
      status: 404,
    });
    assert.ok(
      (
        await workshop(owner, {
          op: "play",
          id: adventure,
          tab: crypto.randomUUID(),
          revision: 2,
          body: { start: "yes" },
        })
      ).ok,
    );
    assert.ok(
      (await workshop(owner, { op: "host", id: adventure, revision: 2 }, other))
        .ok,
    );
    const blocked = await remote.callTool({
      name: "upload_artwork",
      arguments: {
        adventure,
        file: { download_url: origin + "/file", file_id: "test" },
      },
    });
    assert.equal(blocked.isError, true);
    const sendFile = (path: string) =>
      client.callTool({
        name: "upload_artwork",
        arguments: { adventure, path },
      });
    await assert.rejects(sendFile(resolve("package.json")), /MCP_ARTWORK_DIR/);
    const uploaded = await sendFile(resolve("public/maps/plant.png"));
    const asset = (uploaded.structuredContent as { asset: string })?.asset;
    assert.ok(asset, JSON.stringify(uploaded));
    assert.ok(assets.has(asset + ".webp"));
    const attach = await remote.callTool({
      name: "attach_artwork",
      arguments: { adventure, revision: 2, slot: "scene", scene: entry, asset },
    });
    assert.equal(attach.isError, false, JSON.stringify(attach));
    const library = await remote.callTool({ name: "list_artwork" });
    assert.ok(JSON.stringify(library.structuredContent).includes(asset));
    if (process.env.TEST_MCP_BROWSER === "1") {
      const child = spawn(
        "node",
        ["tests/publishing/mcp-browser.mjs", adventure],
        {
          stdio: "inherit",
          env: { ...process.env, APP_ORIGIN: "http://127.0.0.1:3197" },
        },
      );
      assert.equal((await once(child, "exit"))[0], 0);
    }
    // The exact proposed operations can be committed through the normal revision guard.
    const clean = {
      ...proposed.arguments,
      revision: (attach.structuredContent as { revision: number }).revision,
      changes: proposed.arguments.changes.filter((c) => c.op !== "paint_map"),
    };
    const candidate = await client.callTool({
      name: "preview_scene_map",
      arguments: clean,
    });
    assert.equal(candidate.isError, false);
    const commit = await remote.callTool({
      name: "apply_changes",
      arguments: {
        adventure,
        revision: clean.revision,
        changes: clean.changes,
      },
    });
    assert.equal(commit.isError, false);
    const actual = await remote.callTool({ name: "get_map", arguments: args });
    assert.deepEqual(
      (actual.structuredContent as { map: unknown }).map,
      (candidate.structuredContent as { map: unknown }).map,
    );
    const connections = async (body: object) =>
      (
        await auth(
          new Request(origin + "/oauth/connections", {
            method: "POST",
            headers: {
              host: address.address + ":" + address.port,
              origin,
              authorization: "Bearer test",
            },
            body: JSON.stringify(body),
          }),
          { params: Promise.resolve({ action: "connections" }) },
        )
      ).json();
    const rows = await connections({});
    assert.equal(rows.length, 2);
    await connections({
      revoke: rows.find((r: { client: string }) => r.client === "codex").id,
    });
    await assert.rejects(context(origin, fresh.access_token));
    assert.equal((await context(tunnel, chat.access_token)).owner, owner);
    console.log(
      "MCP stdio, HTTP, consent, token rotation, draft, preview, rehearsal, host and revocation passed",
    );
  } finally {
    await client.close();
    await remote.close();
    host.closeAllConnections();
    host.close();
  }
}
