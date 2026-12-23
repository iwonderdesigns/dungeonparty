import { isTunnel } from "../../../../../../contracts/origin";
import { roomsEnabled } from "../../../../../../server/rooms";

const operations = new Set([
  "POST signup",
  "POST token",
  "POST recover",
  "POST logout",
  "GET user",
  "PUT user",
]);
async function handle(
  req: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const host = req.headers.get("host");
  const { action } = await params;
  if (
    !roomsEnabled() ||
    !isTunnel(host) ||
    !operations.has(req.method + " " + action)
  )
    return new Response(null, { status: 404 });
  const origin = "https://" + host;
  if (
    (req.method !== "GET" || req.headers.has("origin")) &&
    req.headers.get("origin") !== origin
  )
    return new Response(null, { status: 403 });
  const url = new URL(
    "/auth/v1/" + action,
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
  );
  const query = new URL(req.url).searchParams;
  if (action === "token") {
    const grant = query.get("grant_type");
    if (grant !== "password" && grant !== "refresh_token")
      return new Response(null, { status: 400 });
    url.searchParams.set("grant_type", grant);
  }
  if (action === "logout") url.searchParams.set("scope", "local");
  if (action === "signup" || action === "recover")
    url.searchParams.set(
      "redirect_to",
      origin + "/login" + (action === "recover" ? "?reset=1" : ""),
    );
  const headers = new Headers({
    apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    "Content-Type": "application/json",
  });
  const bearer = req.headers.get("authorization");
  if (bearer) headers.set("Authorization", bearer);
  const version = req.headers.get("x-supabase-api-version");
  if (version) headers.set("x-supabase-api-version", version);
  if (Number(req.headers.get("content-length")) > 32768)
    return new Response(null, { status: 413 });
  const body = req.method === "GET" ? undefined : await req.text();
  if (body && body.length > 32768) return new Response(null, { status: 413 });
  const result = await fetch(url, {
    method: req.method,
    headers,
    body,
    cache: "no-store",
    redirect: "error",
  });
  return new Response(result.body, {
    status: result.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
export { handle as GET, handle as POST, handle as PUT };
