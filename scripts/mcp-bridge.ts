import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  JSONRPCMessageSchema,
  type JSONRPCMessage,
} from "@modelcontextprotocol/sdk/types.js";
import { realpath, open } from "node:fs/promises";
import { relative, isAbsolute, sep } from "node:path";
import { constants } from "node:fs";
import { maxMapBytes } from "../src/contracts/adventure";

async function artwork(path: unknown) {
  const root = process.env.MCP_ARTWORK_DIR;
  if (!root || typeof path !== "string" || !isAbsolute(root)) throw Error();
  const file = await realpath(path);
  const rel = relative(await realpath(root), file);
  if (
    !rel ||
    rel.split(sep)[0] === ".." ||
    isAbsolute(rel) ||
    !/\.(png|jpe?g|webp)$/i.test(file)
  )
    throw Error();
  const handle = await open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxMapBytes) throw Error();
    const data = await handle.readFile();
    if (data.length > maxMapBytes) throw Error();
    return data.toString("base64");
  } finally {
    await handle.close();
  }
}

export async function bridge(origin: string, token: () => Promise<string>) {
  const io = new StdioServerTransport();
  async function relay(msg: JSONRPCMessage) {
    if (!("method" in msg) || !("id" in msg)) return;
    const upload =
      msg.method === "tools/call" && msg.params?.name === "upload_artwork";
    try {
      if (upload && msg.params) {
        const args = msg.params.arguments as Record<string, unknown>;
        msg.params.arguments = {
          adventure: args.adventure,
          bytes: await artwork(args.path),
        };
      }
      const res = await fetch(origin + "/api/mcp", {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + (await token()),
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw Error();
      const reply = JSONRPCMessageSchema.parse(await res.json());
      if (
        msg.method === "tools/list" &&
        "result" in reply &&
        Array.isArray(reply.result.tools)
      ) {
        for (const tool of reply.result.tools)
          if (tool.name === "upload_artwork") {
            tool.inputSchema.properties.path = {
              type: "string",
              description: "Absolute image path inside MCP_ARTWORK_DIR",
            };
            delete tool.inputSchema.properties.bytes;
            tool.inputSchema.required = ["adventure", "path"];
          }
      }
      await io.send(reply);
    } catch {
      await io.send({
        jsonrpc: "2.0",
        id: msg.id,
        error: {
          code: -32000,
          message: upload
            ? "Check MCP_ARTWORK_DIR, image size and connection."
            : "Check Workshop and run bun run mcp:login. Reread before retrying writes.",
        },
      });
    }
  }
  let queue = Promise.resolve();
  io.onmessage = (message) => {
    queue = queue.then(() => relay(message));
  };
  await io.start();
}
