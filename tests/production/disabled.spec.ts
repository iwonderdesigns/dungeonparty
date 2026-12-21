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
  expect((await request.post("/api/v1/rooms")).status()).toBe(404);
});
