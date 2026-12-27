import { test, expect } from "@playwright/test";
import { blankAction, createDraft } from "../../src/contracts/adventure";
import { compile } from "../../src/server/compile";
import { initial, project, resolve } from "../../src/engine/game";
import type { Command, Role } from "../../src/contracts/game";

test("party notices wait for the roll and retain failed and successful inspections", async ({
  page,
}) => {
  const draft = createDraft(true);
  const scene = draft.scenes[0];
  draft.things.push({ id: "loose", name: "Loose hinge", item: false });
  scene.actions = [
    {
      ...blankAction(),
      when: "loose",
      label: "Lift the hinge",
      ability: "wis",
      success: "A folded note falls out.",
      failure: "The hinge jams.",
    },
  ];
  const piece = scene.sceneMap!.pieces[0];
  piece.inspect = {
    ...blankAction(),
    label: "Check the hinge",
    ability: "wis",
    dc: 12,
    retry: true,
    effect: "loose",
    success: "A pin sticks out.",
    failure: "Rust stains the edge.",
  };
  const pkg = compile(draft, "example", 1, "rehearsal");
  let state = initial(pkg),
    seq = 0;
  function move(role: Role, body: Partial<Command>, die = 1) {
    state = resolve(
      pkg,
      state,
      role,
      {
        ...body,
        observedSeq: String(seq++),
        sceneVisit: 1,
        commandId: crypto.randomUUID(),
      } as Command,
      { roll: () => die },
    )!;
  }
  for (let kind = 0; kind < 3; kind++) move("guest", { type: "recruit", kind });
  let attempts = 0;
  await page.route("**/api/rehearsal", async (route) => {
    const { switchTo } = route.request().postDataJSON();
    if (switchTo && attempts < 3) {
      const action = pkg.scenes[0].actions.find((a) =>
        attempts === 2 ? !a.binding : a.binding?.kind === "inspect",
      )!;
      move("guest", { type: "propose", action: action.id });
      move(
        "dm",
        { type: "confirm", proposalId: state.pending!.proposalId },
        attempts++ ? 20 : 1,
      );
    }
    await route.fulfill({
      json: { view: project(pkg, state, switchTo ?? "guest", seq) },
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page
    .getByRole("button", { name: /Party adventure/ })
    .first()
    .click();
  const notice = page.getByRole("button", { name: /View discoveries/ });
  await page.getByRole("tab", { name: "GM view" }).click();
  const roll = page.getByRole("dialog", { name: /is rolling/ });
  await expect(roll).toContainText("Rust stains");
  await expect(notice).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(notice).toContainText("Inspection failed");
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await page.setViewportSize({ width: 320, height: 600 });
  await page.getByRole("tab", { name: "Player view" }).click();
  await roll.getByRole("button", { name: "Close" }).click();
  await expect(notice).toContainText("New discovery");
  await expect(notice).toBeInViewport({ ratio: 1 });
  const log = page.locator('[data-tab="Log"]');
  await expect(log).toContainText("2 new discoveries");
  await page.getByRole("button", { name: "Close Story" }).click();
  await page.getByRole("button", { name: "Open full map" }).click();
  const map = page.getByRole("dialog", { name: "Scene map" });
  await expect(
    map.getByRole("button", { name: /View discoveries/ }),
  ).toBeInViewport();
  await notice.click();
  await expect(map).toHaveCount(0);
  await expect(log).toBeFocused();
  const trail = page.getByRole("region", { name: "Log", exact: true });
  await expect(trail.getByRole("listitem").first()).toContainText(
    "A pin sticks out.",
  );
  await expect(trail).toContainText("Lift the hinge");
  await expect(trail).not.toContainText("A folded note falls out.");
  await expect(trail.getByRole("listitem").last()).toContainText("Rust stains");
  await expect(log).not.toContainText("new discover");
  await trail.getByRole("tab", { name: "All actions" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(trail.getByRole("tab", { name: "Discoveries" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trail).toHaveCount(0);
  await expect(log).toBeFocused();
  await page.getByRole("tab", { name: "GM view" }).click();
  await expect(roll).toContainText("A folded note falls out.");
  await page.keyboard.press("Escape");
  await notice.click();
  const history = page.getByRole("dialog", { name: "Action trail" });
  const latest = history.getByRole("listitem").first();
  await expect(latest).toContainText("Lift the hinge");
  await expect(latest).toContainText("A folded note falls out.");
  await expect(latest).toContainText("Follow-up");
  await expect(history).not.toContainText("The hinge jams.");
  delete state.history.at(-1)!.inspection;
  expect(
    project(pkg, state, "guest", seq).history.at(-1)?.inspection,
  ).toMatchObject({ followUp: true, passed: true });
});
