import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { context, issuer } from "../../../mcp/oauth";
import { server } from "../../../mcp/tools";
import { scopes } from "../../../mcp/client-config";
import { Denied } from "../../../server/rooms";

export async function POST(req: Request) {
  const origin = issuer(req.headers.get("host"));
  if (!origin) return new Response(null, { status: 404 });
  if (req.headers.has("origin") && req.headers.get("origin") !== origin)
    return new Response(null, { status: 403 });
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer ([\w.-]{1,512})$/i)?.[1];
  const unauthorized = () =>
    new Response(null, {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp", scope="${scopes.join(" ")}"`,
        "Cache-Control": "no-store",
      },
    });
  if (!token) return unauthorized();
  if (Number(req.headers.get("content-length")) > 5700000)
    return new Response(null, { status: 413 });
  try {
    const s = server(await context(origin, token));
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      maxRequestBodySize: 5700000,
      enableJsonResponse: true,
    });
    await s.connect(transport);
    const res = await transport.handleRequest(req);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  } catch (e) {
    return e instanceof Denied
      ? unauthorized()
      : new Response(null, { status: 503 });
  }
}
