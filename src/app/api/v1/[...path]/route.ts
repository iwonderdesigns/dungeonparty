import {
  staff,
  staffCommand,
  PublishingError,
} from "../../../../server/publishing/catalog";
import { createClient } from "@supabase/supabase-js";
import { isStaffTunnel, isTunnel } from "../../../../contracts/origin";
import { z } from "zod";
import { playerRequest, reply } from "../../../../server/player-api";
import {
  db,
  Denied,
  roomsEnabled,
  roomAtlas,
  roomImage,
} from "../../../../server/rooms";
type Context = { params: Promise<{ path: string[] }> };
async function handle(req: Request, { params }: Context) {
  if (!roomsEnabled()) return reply(null, 404);
  const host = req.headers.get("host");
  const tunnel = isTunnel(host);
  const origin = tunnel ? "https://" + host : process.env.APP_ORIGIN!;
  if (tunnel && !isStaffTunnel(host) && (await params).path[0] === "admin")
    return reply(null, 403);
  const write = req.method === "POST";
  if (
    (!tunnel && "http://" + host !== origin) ||
    ((write || req.headers.has("origin")) &&
      req.headers.get("origin") !== origin)
  )
    return reply(null, 403);
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer ([\w.-]{1,4096})$/)?.[1];
  if (!token) return reply(null, 401);
  try {
    const { path } = await params;
    const client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers:
            path[0] === "story-background" || path[0] === "workshop"
              ? { Authorization: "Bearer " + token }
              : {},
          fetch: (url, options) =>
            fetch(url, { ...options, cache: "no-store" }),
        },
      },
    );
    const {
      data: { user },
      error,
    } = await client.auth.getUser(token);
    if (error && (!error.status || error.status >= 500))
      return reply(null, 503);
    if (
      path[0] === "story-background" ||
      (path.length === 1 && ["admin", "workshop"].includes(path[0]) && write)
    ) {
      if (
        error ||
        !user ||
        user.is_anonymous !== false ||
        !user.email_confirmed_at ||
        !z.uuid().safeParse(user.id).success
      )
        return reply(null, 403);
      if (path[0] === "story-background") {
        const { storyBackground } =
          await import("../../../../server/story-background");
        return await storyBackground(req, client, user.id, path);
      }
      const length = Number(req.headers.get("content-length"));
      if (
        req.headers.get("content-type") !== "application/json" ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        length > 1050000
      )
        return reply(null, 400);
      if (path[0] === "workshop") {
        const raw = await req.json().catch(() => null);
        let subject;
        if (raw?.op === "host") {
          const guest = req.headers.get("x-seat");
          if (!guest) return reply(null, 403);
          const seat = await client.auth.getUser(guest);
          if (!seat.data.user?.is_anonymous) return reply(null, 403);
          subject = seat.data.user.id;
        }
        const { workshop } = await import("../../../../server/workshop");
        return await workshop(user.id, raw, subject, client);
      }
      const input = staffCommand.safeParse(await req.json().catch(() => null));
      if (!input.success) return reply(null, 400);
      return reply(await staff(db(), user.id, input.data));
    }
    if (!user?.is_anonymous || !z.uuid().safeParse(user.id).success)
      return reply(null, 401);
    if (
      !write &&
      path.length === 3 &&
      path[0] === "rooms" &&
      path[2] === "atlas" &&
      z.uuid().safeParse(path[1]).success
    )
      return await roomAtlas(user.id, path[1]);
    if (
      !write &&
      path.length === 4 &&
      path[0] === "rooms" &&
      path[2] === "images" &&
      z.uuid().safeParse(path[1]).success &&
      z.uuid().safeParse(path[3]).success
    )
      return await roomImage(user.id, path[1], path[3]);
    return await playerRequest(req, path, user.id);
  } catch (error) {
    if (error instanceof PublishingError)
      return reply({ message: error.message }, error.status);
    return reply(null, error instanceof Denied ? error.status : 503);
  }
}
export { handle as GET, handle as POST };
