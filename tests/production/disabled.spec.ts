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
