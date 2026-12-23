import { simulate } from "../../../server/publishing/practice";
import { isTunnel } from "../../../contracts/origin";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enabled, start, lookup } from "../../../server/local";
import { command, id } from "../../../contracts/game";

const request = z.union([
  z.strictObject({ simulate: z.string().regex(/^[0-9]{1,16}$/) }),
  z.strictObject({ start: id }),
  z.strictObject({ switchTo: z.enum(["guest", "dm"]) }),
  z.strictObject({ role: z.enum(["guest", "dm"]), command }),
  z.strictObject({ view: z.enum(["guest", "dm"]) }),
]);
function reply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(req: NextRequest) {
  if (!enabled()) return reply(null, 404);
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  const local =
    host &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    origin === `http://${host}`;
  const tunnel = isTunnel(host) && origin === "https://" + host;
  if (!local && !tunnel) return reply(null, 403);
  if (
    req.headers.get("content-type") !== "application/json" ||
    !req.headers.has("content-length") ||
    Number(req.headers.get("content-length")) > 4096
  )
    return reply(null, 400);
  const result = request.safeParse(await req.json().catch(() => null));
  if (!result.success) return reply(null, 400);
  const body = result.data;
  if ("start" in body) {
    const session = start(body.start);
    if (!session) return reply(null, 404);
    const res = reply({ view: session.room.view() });
    res.cookies.set("rehearsal", session.key, {
      httpOnly: true,
      secure: tunnel,
      sameSite: "strict",
      path: "/api/rehearsal",
    });
    return res;
  }
  const room = lookup(req.cookies.get("rehearsal")?.value ?? "");
  if (!room) return reply(null, 404);
  if ("simulate" in body) {
    if (room.role !== "dm") return reply(null, 403);
    if (body.simulate !== String(room.seq)) return reply(null, 409);
    return reply({
      view: room.view(),
      simulation: simulate(room.pkg, room.state),
    });
  }
  if ("switchTo" in body) room.role = body.switchTo;
  if ("view" in body && body.view !== room.role) return reply(null, 403);
  if ("command" in body) {
    if (body.role !== room.role) return reply(null, 403);
    const receipt = room.execute(body.command);
    if (!receipt) return reply(null, 409);
    return reply({
      view: room.view(),
      receipt: { ...receipt, commandId: body.command.commandId },
    });
  }
  return reply({ view: room.view() });
}
