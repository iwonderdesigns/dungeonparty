import { isTunnel } from "../../../../contracts/origin";
import { NextRequest } from "next/server";
import { createHmac, randomBytes } from "node:crypto";
import { embeddedEnabled } from "../../../../server/embedded";
import { Denied } from "../../../../server/rooms";
import { playerRequest, reply } from "../../../../server/player-api";

async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (!embeddedEnabled()) return reply(null, 404);
  const host = req.headers.get("host") ?? "";
  const secure = isTunnel(host);
  const origin = (secure ? "https://" : "http://") + host;
  if (
    (!secure && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) ||
    (req.method === "POST" && req.headers.get("origin") !== origin) ||
    req.headers.get("x-practice") !== "1"
  )
    return reply(null, 403);
  const cookie = req.cookies.get("practice")?.value;
  const existing = cookie && /^[a-f0-9]{64}$/.test(cookie);
  const token = existing ? cookie : randomBytes(32).toString("hex");
  const subject = createHmac("sha256", process.env.RECOVERY_VERIFIER_KEY!)
    .update("practice:" + token)
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  try {
    const { path } = await params;
    if (
      !existing &&
      path[0] === "session" &&
      path.length === 1 &&
      req.method === "POST"
    ) {
      const res = reply(true);
      res.headers.set(
        "Set-Cookie",
        `practice=${token}; HttpOnly; SameSite=Strict; Path=/api/practice; Max-Age=2592000${secure ? "; Secure" : ""}`,
      );
      return res;
    }
    if (!existing) return reply(null, 401);
    if (path[0] === "session") return reply(true);
    return await playerRequest(req, path, subject);
  } catch (error) {
    return reply(null, error instanceof Denied ? error.status : 503);
  }
}
export { handle as GET, handle as POST };
