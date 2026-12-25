import { expect, test } from "@playwright/test";

test("production refuses the local flag", async ({ request, baseURL }) => {
  const home = await request.get("/");
  expect(home.ok()).toBeTruthy();
  expect(await home.text()).not.toContain("Copperbell");
  const response = await request.post("/api/rehearsal", {
    headers: { origin: baseURL! },
    data: { start: "copperbell" },
  });
  expect(response.status()).toBe(404);
});

test("production refuses local practice rooms", async ({ request }) => {
  expect((await request.post("/api/practice/session")).status()).toBe(404);
  expect((await request.post("/api/v1/rooms")).status()).toBe(404);
});

test("production hides practice publishing", async ({ request }) => {
  expect((await request.get("/admin")).status()).toBe(404);
  expect((await request.post("/api/v1/admin")).status()).toBe(404);
});

test("production hides agent access and OAuth discovery", async ({
  request,
}) => {
  expect((await request.post("/api/mcp")).status()).toBe(404);
  expect((await request.post("/oauth/register")).status()).toBe(404);
  expect(
    (
      await request.get("/.well-known/oauth-protected-resource/api/mcp")
    ).status(),
  ).toBe(404);
  expect((await request.get("/oauth/authorize")).status()).toBe(404);
});
