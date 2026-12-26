import { expect, test } from "@playwright/test";
import story from "../../campaigns/bellbringers.json";

test("keyboard-only rehearsal at narrow width with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.addStyleTag({ content: "html {font-size: 200%}" });
  const key = (name: string) => page.keyboard.press(name);
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  await fits();
  const start = page.getByRole("button", { name: story.title });
  await key("Tab");
  await expect(start).toBeFocused();
  await key("Enter");
  await expect(
    page.getByRole("heading", { name: story.scenes[0].location.name }),
  ).toBeFocused();
  await fits();
  await key("Tab");
  const first = page.getByRole("button", {
    name: "Add " + story.heroes[0].name,
  });
  for (let i = 1; i <= 3; i++) {
    await expect(first).toBeFocused();
    await key("Enter");
    await expect(
      page
        .getByRole("region", { name: "Players" })
        .getByRole("listitem")
        .filter({ hasText: "Hero " + i }),
    ).toContainText(story.heroes[0].name);
  }
  await expect(
    page.getByRole("button", { name: "Propose · Ask" }),
  ).toBeFocused();
  await key("Tab");
  await key("Enter");
  await expect(
    page.getByRole("button", { name: "Switch to GM" }),
  ).toBeFocused();
  await key("Enter");
  await expect(
    page.getByRole("button", { name: "Confirm proposal" }),
  ).toBeFocused();
  await key("Enter");
  await expect(page.getByRole("status")).toBeFocused();
  await fits();
});
