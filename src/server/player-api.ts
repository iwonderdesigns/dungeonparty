import { z } from "zod";
import { admission, move } from "../contracts/room";
import { admit, heartbeat, version, play, readRoom } from "./rooms";
export function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...(status === 429 ? { "Retry-After": "60" } : {}),
    },
  });
}

export async function playerRequest(
  req: Request,
  path: string[],
  subject: string,
) {
  const write = req.method === "POST";
  const [kind, roomId, action] = path;
  const room =
    path.length === 3 && kind === "rooms" && z.uuid().safeParse(roomId).success;
  if (!write && room && action === "version")
    return reply(await version(subject, roomId));
  if (!write)
    return room && action === "view"
      ? reply(await readRoom(subject, roomId))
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
      ? reply(await heartbeat(subject, roomId))
      : reply(null, 400);
  if (room && action === "commands") {
    const input = move.safeParse(body);
    return input.success
      ? reply(await play(subject, roomId, input.data))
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
  return reply(await admit(subject, key.toLowerCase(), input.data));
}
