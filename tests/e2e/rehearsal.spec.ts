import { test, expect } from "@playwright/test";
import { propose } from "../moves";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";
const api = "/api/rehearsal";
const headers = { origin: "http://127.0.0.1:3197" };
for (const pkg of [tower, train])
  test(pkg.title, async ({ page, request }) => {
    await page.goto("/");
    const click = (name: string) => page.getByRole("button", { name }).click();
    const secret = pkg.scenes[0].dm.secret!;
    expect(await page.content()).not.toContain(secret);
    const guest = page.waitForResponse((r) => r.url().endsWith(api));
    await click(pkg.title);
    const res = await guest;
    expect(res.headers()["cache-control"]).toContain("no-store");
    for (const hidden of [
      secret,
      pkg.scenes[1].read,
      "effects",
      "facts",
      "Continue with the item",
    ])
      expect(await res.text()).not.toContain(hidden);
    const post = (data: unknown) => page.request.post(api, { headers, data });
    expect(
      (await request.post(api, { headers, data: { view: "dm" } })).status(),
    ).toBe(404);
    expect((await post({ view: "dm" })).status()).toBe(403);
    await propose(page);
    await page.getByRole("tab", { name: "GM view" }).click();
    await expect(page.getByText(secret, { exact: false })).toBeVisible();
    const response = page.waitForResponse((r) => r.url().endsWith(api));
    await click("Confirm proposal");
    const accepted = await response;
    const body = accepted.request().postDataJSON();
    expect((await (await post(body)).json()).receipt).toMatchObject({
      acceptedSeq: "2",
      replayed: true,
    });
    expect(
      (
        await post({
          ...body,
          command: {
            ...body.command,
            type: "confirm",
            proposalId: crypto.randomUUID(),
          },
        })
      ).status(),
    ).toBe(409);
    await page.getByRole("tab", { name: "Player view" }).click();
    await expect(
      page
        .getByRole("region", { name: "Party inventory" })
        .getByText(pkg.items[0]),
    ).toBeVisible();
    await expect(page.getByText(secret, { exact: false })).toHaveCount(0);
    await page.getByRole("tab", { name: "GM view" }).click();
    await click("Continue with the item");
    await expect(page.getByText(pkg.scenes[1].read)).toHaveCount(0);
    await page.getByRole("tab", { name: "Player view" }).click();
    await expect(page.getByText(pkg.scenes[1].read)).toBeVisible();
    await page.getByRole("tab", { name: "GM view" }).click();
    await click("Reset adventure");
    const reset = page.getByRole("alertdialog");
    await expect(reset.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(reset).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Continue with the item" }),
    ).toHaveCount(0);
    await click("Reset adventure");
    await reset.getByRole("button", { name: "Reset" }).click();
    await expect(
      page.getByRole("region", { name: "Party inventory" }).getByText("Empty"),
    ).toBeVisible();
    await click("Continue without it");
    await expect(page.getByText("Rehearsal complete")).toBeVisible();
  });

test("solo rehearsal accepts only the matching HTTPS tunnel origin off loopback", async ({
  request,
}) => {
  const host = "macmini.karim.cloud";
  const start = (origin: string, target = host) =>
    request.post(api, {
      headers: { host: target, origin },
      data: { start: tower.id },
    });
  const response = await start(`https://${host}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["set-cookie"]).toContain("Secure");
  expect((await start(`http://${host}`)).status()).toBe(403);
  expect((await start("https://example.org")).status()).toBe(403);
  expect((await start(`https://${host}`, "localhost:3197")).status()).toBe(403);
});
