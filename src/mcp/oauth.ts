import "server-only";
import OAuth from "@node-oauth/oauth2-server";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { db, Denied, roomsEnabled } from "../server/rooms";
import { isTunnel } from "../contracts/origin";
import type { Context } from "./tools";
import { scopes, redirect as localRedirect } from "./client-config";
import { z } from "zod";

export function issuer(host: string | null) {
  if (
    !roomsEnabled() ||
    process.env.ENABLE_MCP !== "1" ||
    !/^[a-f0-9]{64}$/i.test(process.env.MCP_SESSION_KEY ?? "")
  )
    return;
  if ("http://" + host === process.env.APP_ORIGIN)
    return process.env.APP_ORIGIN;
  if (isTunnel(host) && "https://" + host === process.env.MCP_TUNNEL_ORIGIN)
    return "https://" + host;
}

export function registration(origin: string) {
  const local = origin.startsWith("http:");
  return {
    id: local ? "codex" : "chatgpt",
    redirectUris: [
      local
        ? localRedirect
        : "https://chatgpt.com/connector_platform_oauth_redirect",
    ],
    grants: ["authorization_code", "refresh_token"],
  };
}
export function authorizeParams(origin: string, params: URLSearchParams) {
  const c = registration(origin);
  const p = Object.fromEntries(params);
  const scope = p.scope?.split(" ") ?? scopes;
  if (
    p.client_id !== c.id ||
    p.redirect_uri !== c.redirectUris[0] ||
    p.response_type !== "code" ||
    !p.state ||
    p.state.length > 2048 ||
    p.code_challenge_method !== "S256" ||
    !/^[a-zA-Z0-9_-]{43}$/.test(p.code_challenge) ||
    !scopes.every((s) => scope.includes(s)) ||
    scope.some((s) => !scopes.includes(s) && s !== "offline_access") ||
    (p.resource && p.resource !== origin + "/api/mcp")
  )
    throw new Denied(400);
  return {
    client_id: c.id,
    redirect_uri: p.redirect_uri,
    state: p.state,
    response_type: "code",
    code_challenge: p.code_challenge,
    code_challenge_method: "S256",
    scope: scopes.join(" "),
  };
}
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const sessionSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_at: z.number(),
});
type Session = z.infer<typeof sessionSchema>;
function key() {
  return Buffer.from(
    z
      .string()
      .regex(/^[a-f0-9]{64}$/i)
      .parse(process.env.MCP_SESSION_KEY),
    "hex",
  );
}
function seal(session: Session, owner: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(sessionSchema.parse(session))),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
function open(box: string, owner: string) {
  const data = Buffer.from(box, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(owner));
  cipher.setAuthTag(data.subarray(12, 28));
  return sessionSchema.parse(
    JSON.parse(
      Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString(),
    ),
  );
}
function supabase(token?: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: token ? { Authorization: "Bearer " + token } : {},
        fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
      },
    },
  );
}
export async function identity(token: string) {
  const {
    data: { user },
  } = await supabase().auth.getUser(token);
  if (!user?.email_confirmed_at || user.is_anonymous !== false)
    throw new Denied(403);
  return user.id;
}

function oauth(origin: string, session?: Session) {
  const client = registration(origin);
  const model: OAuth.AuthorizationCodeModel & OAuth.RefreshTokenModel = {
    async getClient(id, secret) {
      return id === client.id && !secret ? client : false;
    },
    async validateScope() {
      return scopes;
    },
    async saveAuthorizationCode(code, c, user) {
      if (!session) throw new Denied(401);
      await db().execute(
        sql`delete from dungeon.agent_grants where expires<=now()`,
      );
      await db()
        .execute(sql`insert into dungeon.agent_grants(owner_id,issuer,client,redirect_uri,challenge,session_box,code_hash,expires)
 values(${user.id},${origin},${c.id},${code.redirectUri},${code.codeChallenge},${seal(session, user.id)},${hash(code.authorizationCode)},${code.expiresAt.toISOString()})`);
      return { ...code, client: c, user };
    },
    async getAuthorizationCode(code) {
      const [r] = await db().execute(
        sql`select id,expires,redirect_uri,challenge from dungeon.agent_grants where issuer=${origin} and code_hash=${hash(code)} and expires>now()`,
      );
      return (
        r && {
          client,
          user: { grant: r.id },
          authorizationCode: code,
          expiresAt: new Date(String(r.expires)),
          redirectUri: String(r.redirect_uri),
          scope: scopes,
          codeChallenge: String(r.challenge),
          codeChallengeMethod: "S256",
        }
      );
    },
    async revokeAuthorizationCode(code) {
      return !!(
        await db().execute(
          sql`update dungeon.agent_grants set code_hash=null where issuer=${origin} and code_hash=${hash(code.authorizationCode)} returning id`,
        )
      ).length;
    },
    async saveToken(t, c, user) {
      const [r] = await db().execute(
        sql`update dungeon.agent_grants set access_hash=${hash(t.accessToken)},refresh_hash=${hash(t.refreshToken!)},access_until=${t.accessTokenExpiresAt!.toISOString()},expires=${t.refreshTokenExpiresAt!.toISOString()} where id=${user.grant} and issuer=${origin} and expires>now() returning id`,
      );
      return r && { ...t, accessToken: t.accessToken, user, client: c };
    },
    async getRefreshToken(token) {
      const [r] = await db().execute(
        sql`select id,expires from dungeon.agent_grants where refresh_hash=${hash(token)} and issuer=${origin} and expires>now()`,
      );
      return (
        r && {
          user: { grant: r.id },
          refreshToken: token,
          refreshTokenExpiresAt: new Date(String(r.expires)),
          client,
          scope: scopes,
        }
      );
    },
    async revokeToken(token) {
      return !!(
        await db().execute(
          sql`update dungeon.agent_grants set refresh_hash=null where refresh_hash=${hash(token.refreshToken)} and issuer=${origin} returning id`,
        )
      ).length;
    },
    // Access is checked by context() together with live Supabase identity and issuer.
    async getAccessToken() {
      return false;
    },
  };
  return new OAuth({
    model,
    requirePKCE: true,
    accessTokenLifetime: 900,
    authorizationCodeLifetime: 120,
    refreshTokenLifetime: 2592000,
    requireClientAuthentication: {
      authorization_code: false,
      refresh_token: false,
    },
  });
}

export async function approve(
  origin: string,
  params: URLSearchParams,
  input: unknown,
) {
  const p = authorizeParams(origin, params);
  const session = sessionSchema.parse(input);
  const id = await identity(session.access_token);
  const code = await oauth(origin, session).authorize(
    new OAuth.Request({ method: "GET", query: p, headers: {} }),
    new OAuth.Response(),
    { authenticateHandler: { handle: () => ({ id }) } },
  );
  const dest = new URL(p.redirect_uri);
  dest.search = new URLSearchParams({
    state: p.state,
    code: code.authorizationCode,
    iss: origin,
  }).toString();
  return dest.href;
}
export async function exchange(origin: string, body: Record<string, string>) {
  if (
    (body.resource && body.resource !== origin + "/api/mcp") ||
    (body.scope &&
      body.grant_type === "refresh_token" &&
      body.scope !== scopes.join(" ")) ||
    (body.grant_type === "authorization_code" &&
      body.redirect_uri !== registration(origin).redirectUris[0])
  )
    throw new Denied(400);
  const response = new OAuth.Response();
  await oauth(origin).token(
    new OAuth.Request({
      method: "POST",
      query: {},
      body,
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "content-length": String(new URLSearchParams(body).toString().length),
      },
    }),
    response,
  );
  return response.body;
}
export async function context(origin: string, token: string): Promise<Context> {
  const { owner, session } = await db().transaction(async (tx) => {
    const [r] = await tx.execute(
      sql`select id,owner_id,session_box from dungeon.agent_grants where issuer=${origin} and access_hash=${hash(token)} and access_until>now() and expires>now() for update`,
    );
    if (!r) throw new Denied(401);
    const owner = String(r.owner_id);
    let session = open(String(r.session_box), owner);
    if (session.expires_at * 1000 < Date.now() + 60000) {
      const { data } = await supabase().auth.refreshSession({
        refresh_token: session.refresh_token,
      });
      if (!data.session || data.user?.id !== owner) throw new Denied(401);
      session = sessionSchema.parse(data.session);
      await tx.execute(
        sql`update dungeon.agent_grants set session_box=${seal(session, owner)} where id=${r.id}`,
      );
    }
    return { owner, session };
  });
  if ((await identity(session.access_token)) !== owner) throw new Denied(401);
  return {
    owner,
    client: supabase(session.access_token),
    origin,
    local: origin.startsWith("http:"),
  };
}
