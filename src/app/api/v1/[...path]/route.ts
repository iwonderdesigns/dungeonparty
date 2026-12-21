import {
  staff,
  staffCommand,
  PublishingError,
} from "../../../../server/publishing/catalog";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { admission, move } from "../../../../contracts/room";
import {
  db,
  admit,
  heartbeat,
  version,
  Denied,
  play,
  readRoom,
  roomsEnabled,
} from "../../../../server/rooms";

type Context = { params: Promise<{ path: string[] }> };
function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(status === 429 ? { "Retry-After": "60" } : {}),
    },
  });
}

async function handle(req: Request, { params }: Context) {
  if (!roomsEnabled()) return reply(null, 404);
  const origin = process.env.APP_ORIGIN!;
  const write = req.method === "POST";
  if (
    "http://" + req.headers.get("host") !== origin ||
    (write && req.headers.get("origin") !== origin)
  )
    return reply(null, 403);
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer ([\w.-]{1,4096})$/)?.[1];
  if (!token) return reply(null, 401);
  try {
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
    const { path } = await params;
    if (path.length === 1 && path[0] === "admin" && write) {
      if (
        error ||
        !user ||
        user.is_anonymous !== false ||
        !user.email_confirmed_at ||
        !z.uuid().safeParse(user.id).success
      )
        return reply(null, 403);
      const length = Number(req.headers.get("content-length"));
      if (
        req.headers.get("content-type") !== "application/json" ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        length > 1050000
      )
        return reply(null, 400);
      const input = staffCommand.safeParse(await req.json().catch(() => null));
      if (!input.success) return reply(null, 400);
      return reply(await staff(db(), user.id, input.data));
    }
    if (!user?.is_anonymous || !z.uuid().safeParse(user.id).success)
      return reply(null, 401);
    const [kind, roomId, action] = path;
    const room =
      path.length === 3 &&
      kind === "rooms" &&
      z.uuid().safeParse(roomId).success;
    if (!write && room && action === "version")
      return reply(await version(user.id, roomId));
    if (!write)
      return room && action === "view"
        ? reply(await readRoom(user.id, roomId))
        : reply(null, 404);
    if (
      req.headers.get("content-type") !== "application/json" ||
      !/^\d{1,4}$/.test(req.headers.get("content-length") ?? "") ||
      Number(req.headers.get("content-length")) > 4096
    )
      return reply(null, 400);
    const body = await req.json().catch(() => null);
    if (room && action === "heartbeat")
      return z.strictObject({}).safeParse(body).success
        ? reply(await heartbeat(user.id, roomId))
        : reply(null, 400);
    if (room && action === "commands") {
      const input = move.safeParse(body);
      return input.success
        ? reply(await play(user.id, roomId, input.data))
        : reply(null, 400);
    }
    const key = req.headers.get("idempotency-key");
    const input = admission.safeParse(body);
    if (
      path.length !== 1 ||
      !input.success ||
      input.data.type !== kind ||
      !key ||
      !z.uuid().safeParse(key).success
    )
      return reply(null, 400);
    return reply(await admit(user.id, key.toLowerCase(), input.data));
  } catch (error) {
    if (error instanceof PublishingError)
      return reply({ message: error.message }, error.status);
    return reply(null, error instanceof Denied ? error.status : 503);
  }
}
export { handle as GET, handle as POST };
