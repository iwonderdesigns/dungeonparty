import {
  approve,
  exchange,
  issuer,
  registration,
  identity,
} from "../../../mcp/oauth";
import { db, Denied } from "../../../server/rooms";
import { sql } from "drizzle-orm";
import { reply } from "../../../server/player-api";
import { z } from "zod";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const origin = issuer(req.headers.get("host"));
  if (!origin) return reply(null, 404);
  const { action } = await params;
  if (Number(req.headers.get("content-length")) > 32768)
    return reply(null, 413);
  try {
    if (action === "token") {
      if (
        !req.headers
          .get("content-type")
          ?.startsWith("application/x-www-form-urlencoded")
      )
        return reply({ error: "invalid_request" }, 400);
      const body = Object.fromEntries(new URLSearchParams(await req.text()));
      return reply(await exchange(origin, body));
    }
    const data = await req.json();
    if (action === "register") {
      const c = registration(origin);
      if (
        data.redirect_uris?.length !== 1 ||
        data.redirect_uris[0] !== c.redirectUris[0] ||
        (data.token_endpoint_auth_method &&
          data.token_endpoint_auth_method !== "none")
      )
        return reply({ error: "invalid_client_metadata" }, 400);
      return reply(
        {
          client_id: c.id,
          redirect_uris: c.redirectUris,
          grant_types: c.grants,
          response_types: ["code"],
          token_endpoint_auth_method: "none",
        },
        201,
      );
    }
    if (req.headers.get("origin") !== origin) return reply(null, 403);
    if (action === "approve")
      return reply({
        redirect: await approve(
          origin,
          new URLSearchParams(data.query),
          data.session,
        ),
      });
    if (action === "connections") {
      const owner = await identity(
        req.headers
          .get("authorization")
          ?.match(/^Bearer ([\w.-]{1,4096})$/)?.[1] ?? "",
      );
      if (data.revoke !== undefined)
        await db().execute(
          sql`delete from dungeon.agent_grants where owner_id=${owner} and id=${z.uuid().parse(data.revoke)}`,
        );
      return reply(
        await db().execute(
          sql`select id,client,created,issuer from dungeon.agent_grants where owner_id=${owner} and expires>now() and access_hash is not null order by created desc`,
        ),
      );
    }
    return reply(null, 404);
  } catch (err) {
    return reply(
      { error: action === "token" ? "invalid_grant" : "invalid_request" },
      err instanceof Denied ? err.status : 400,
    );
  }
}
