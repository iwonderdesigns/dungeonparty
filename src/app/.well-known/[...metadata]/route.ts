import { issuer } from "../../../mcp/oauth";
import { scopes } from "../../../mcp/client-config";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ metadata: string[] }> },
) {
  const origin = issuer(req.headers.get("host"));
  const path = (await params).metadata.join("/");
  if (origin) {
    if (
      ["oauth-protected-resource/api/mcp", "oauth-protected-resource"].includes(
        path,
      )
    )
      return Response.json({
        resource: origin + "/api/mcp",
        authorization_servers: [origin],
        scopes_supported: scopes,
        bearer_methods_supported: ["header"],
      });
    if (path === "oauth-authorization-server")
      return Response.json({
        issuer: origin,
        authorization_endpoint: origin + "/oauth/authorize",
        token_endpoint: origin + "/oauth/token",
        registration_endpoint: origin + "/oauth/register",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        token_endpoint_auth_methods_supported: ["none"],
        scopes_supported: scopes,
        code_challenge_methods_supported: ["S256"],
        authorization_response_iss_parameter_supported: true,
      });
  }
  return new Response(null, { status: 404 });
}
