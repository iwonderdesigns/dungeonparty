import { test, expect } from "@playwright/test";

test("shared practice joins from a link and starts across four profiles", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  const pages = await Promise.all(
    Array.from({ length: 4 }, () => browser.newPage()),
  );
  const [dm, ...guests] = pages;
  try {
    await dm.goto("/");
    await dm.getByRole("button", { name: /Host ·/ }).click();
    await dm.getByText("I saved my code").click();
    const invite = await dm.getByTestId("invite").innerText();
    for (const [index, guest] of guests.entries()) {
      await guest.goto(baseURL + "/#join=" + invite);
      await expect(guest.getByText("You’re invited")).toBeVisible();
      expect(new URL(guest.url()).hash).toBe("");
      await guest.getByText("Join or reclaim seat").click();
      await guest.getByText("I saved my code").click();
      await guest.getByLabel("Hero name").fill("Robin " + index);
      await expect(guest.getByText(/Prepare the opening/)).toHaveCount(0);
    }
    const start = dm.getByRole("button", { name: /Start adventure/ });
    await expect(start).toBeDisabled();
    await Promise.all(
      guests.map((page) =>
        page.getByRole("button", { name: /Ready up/ }).click(),
      ),
    );
    await expect(start).toBeEnabled({ timeout: 12000 });
    await guests[0].getByText("Change hero").click();
    await expect(start).toBeDisabled();
    await guests[0].getByRole("button", { name: /Ready up/ }).click();
    await start.click();
    for (const page of pages) {
      await expect(page.getByText(/Current goal/i)).toBeVisible({
        timeout: 12000,
      });
      await expect(page.getByText(/Switch to/)).toHaveCount(0);
    }
    await dm.reload();
    await dm.getByText("Resume last room").click();
    await expect(dm.getByRole("button", { name: "Pause game" })).toBeVisible();
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
});

test("one ready player and the DM can play the opening turn", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(60000);
  const dm = await browser.newPage(),
    guest = await browser.newPage();
  try {
    await dm.goto("/");
    await dm.getByRole("button", { name: /Host ·/ }).click();
    await dm.getByText("I saved my code").click();
    const start = dm.getByRole("button", { name: /Start adventure/ });
    await expect(start).toBeDisabled();
    await guest.goto(
      baseURL + "/#join=" + (await dm.getByTestId("invite").innerText()),
    );
    await expect(guest.getByText("You’re invited")).toBeVisible();
    await guest.getByText("Join or reclaim seat").click();
    await guest.getByText("I saved my code").click();
    await guest.getByLabel("Hero name").fill("Ash");
    await expect(dm.getByText(/0 of 1 ready/)).toBeVisible();
    await expect(start).toBeDisabled();
    await guest.getByRole("button", { name: /Ready up/ }).click();
    await start.click();
    await guest
      .getByRole("button", { name: /Propose · Promise to find/ })
      .click();
    await dm.getByRole("button", { name: /Confirm proposal/ }).click();
    await expect(
      dm.getByRole("button", { name: /Climb to the belfry/ }),
    ).toBeVisible();
  } finally {
    await guest.close();
    await dm.close();
  }
});
