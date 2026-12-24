import { expect, it, vi } from "vitest";
import { POST } from "../src/app/api/v1/[...path]/route";
const { getUser, staff } = vi.hoisted(() => ({
  getUser: vi.fn(),
  staff: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser } }),
}));
vi.mock("../src/server/rooms", () => ({
  roomsEnabled: () => true,
  db: () => ({}),
}));
vi.mock("../src/server/publishing/catalog", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../src/server/publishing/catalog")
  >()),
  staff,
}));
it("requires a verified named staff identity and an approved origin before dispatch", async () => {
  const origin = "http://127.0.0.1:3197";
  vi.stubEnv("APP_ORIGIN", origin);
  try {
    const send = (
      from = origin,
      body = '{"type":"list"}',
      host = "127.0.0.1:3197",
    ) =>
      POST(
        new Request(origin + "/api/v1/admin", {
          method: "POST",
          body,
          headers: {
            host,
            origin: from,
            authorization: "Bearer synthetic",
            "content-type": "application/json",
            "content-length": String(body.length),
          },
        }),
        { params: Promise.resolve({ path: ["admin"] }) },
      );
    const named = {
      id: crypto.randomUUID(),
      is_anonymous: false,
      email_confirmed_at: "2026-01-01",
    };
    expect((await send("https://example.org")).status).toBe(403);
    const tunnel = "macmini.karim.cloud";
    const other = "other.karim.cloud";
    expect((await send("https://" + other, undefined, other)).status).toBe(403);
    expect((await send("https://" + other, undefined, tunnel)).status).toBe(
      403,
    );
    expect((await send("http://" + tunnel, undefined, tunnel)).status).toBe(
      403,
    );
    expect(getUser).not.toHaveBeenCalled();
    for (const user of [
      null,
      { ...named, is_anonymous: true },
      { ...named, email_confirmed_at: null },
    ]) {
      getUser.mockResolvedValueOnce({ data: { user } });
      expect((await send()).status).toBe(403);
    }
    getUser.mockResolvedValue({ data: { user: named } });
    expect((await send(origin, '{"type":"list","user":"other"}')).status).toBe(
      400,
    );
    for (const paging of [
      { page: 0 },
      { page: 1.5 },
      { size: 1000 },
      { view: "seats" },
    ]) {
      expect(
        (await send(origin, JSON.stringify({ type: "list", ...paging })))
          .status,
      ).toBe(400);
    }
    expect(staff).not.toHaveBeenCalled();
    staff.mockResolvedValue({ roles: ["author"] });
    expect((await send()).status).toBe(200);
    expect((await send("https://" + tunnel, undefined, tunnel)).status).toBe(
      200,
    );
    expect(staff).toHaveBeenCalledTimes(2);
    expect(staff).toHaveBeenCalledWith({}, named.id, { type: "list" });
  } finally {
    vi.unstubAllEnvs();
  }
});
