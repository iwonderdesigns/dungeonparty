import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FieldGuide } from "../src/app/field-guide";
import { IconButton } from "../src/app/icon-button";
import { PlayerSidebar } from "../src/app/player-sidebar";
import { Scene } from "../src/app/table";
import { initial, project, resolve } from "../src/engine/game";
import { parseCampaign } from "../src/engine/content";
import story from "../campaigns/bellbringers.json";

const pkg = parseCampaign(story);
function player(seat: number, role: "guest" | "dm" = "guest") {
  const size = seat + 1;
  let state = initial(pkg);
  for (let index = 0; index < size; index++)
    state = resolve(
      pkg,
      state,
      "guest",
      {
        type: "recruit",
        kind: index,
        observedSeq: String(index),
        commandId: crypto.randomUUID(),
        sceneVisit: 1,
      },
      { seat: index, size },
    )!;
  return project(pkg, state, role, size, {
    seat: role === "dm" ? -1 : seat,
    size,
  });
}

it("separates the player's references from the scene and uses only public map pieces", () => {
  const view = player(0);
  const character = createElement(PlayerSidebar, {
    view: {
      role: "guest",
      phase: "active",
      epoch: "1",
      roomId: "room",
      guests: 1,
      minimumGuests: 1,
      title: pkg.title,
      observedSeq: "1",
      scene: view,
    },
    offline: false,
    edit: () => {},
  });
  const guide = renderToStaticMarkup(
    createElement(FieldGuide, { view, act: () => {} }, character),
  );
  for (const label of [
    "My Character",
    "Current Goal",
    "My Location",
    "Journey Map",
    "Our Actions",
    "Party inventory",
  ])
    expect(guide).toContain(label);
  expect(guide).toContain('aria-label="Expand scene map"');
  expect(guide).toContain('class="journey-preview"');
  expect(guide).not.toContain("Hidden chest");
  expect(guide).toContain(view.history.at(-1)!.action);
  const main = renderToStaticMarkup(
    createElement(Scene, { view, sidebar: true, act: () => {} }),
  );
  expect(main).not.toMatch(
    /scene-goal|You are hero|The lead hero proposes|Party ·/,
  );
  expect(main).toContain("data-propose");
});

it("keeps support actions available when another player leads", () => {
  const main = renderToStaticMarkup(
    createElement(Scene, { view: player(1), sidebar: true, act: () => {} }),
  );
  expect(main).toContain("Lead with hero 2");
  expect(main).toContain("Help using hero 2");
  expect(main).not.toContain("data-propose");
});

it.each(["guest", "dm"] as const)(
  "gives the %s a separate, labelled dialog for each detail",
  (role) => {
    const view = project(pkg, initial(pkg), role, 0);
    const html = renderToStaticMarkup(
      createElement(FieldGuide, { view, act: () => {} }),
    );
    const dialogs = html.match(/<dialog\b[\s\S]*?<\/dialog>/g) ?? [];
    expect(dialogs).toHaveLength(4);
    for (const title of [
      "Characters",
      "Scene map",
      "Journey",
      "Action trail",
    ]) {
      const dialog = dialogs.find((item) => item.includes(`>${title}</h2>`))!;
      const label = dialog.match(/aria-labelledby="([^"]+)"/)?.[1];
      expect(dialog).toContain(`<h2 id="${label}">${title}</h2>`);
      expect(dialog).not.toContain("<nav");
      expect(dialog).toContain(">Close</button>");
    }
  },
);

it("gives the GM party cards and hidden scenery while keeping private guidance in the scene", () => {
  const view = player(1, "dm");
  const guide = renderToStaticMarkup(
    createElement(FieldGuide, { view, act: () => {} }),
  );
  for (const label of [
    "Game master",
    "Party lead",
    "Characters",
    "Current Goal",
    "Party Location",
    "Journey Map",
    "Party Actions",
    "Party inventory",
    "Hidden chest",
    'aria-label="Scene map"',
    'class="journey-preview"',
  ])
    expect(guide).toContain(label);
  expect(guide).not.toMatch(/My Character|My Location|Move my hero/);
  const main = renderToStaticMarkup(
    createElement(Scene, { view, sidebar: true, act: () => {} }),
  );
  expect(main).toContain("Private scene guide");
  expect(main).not.toMatch(
    /Current goal|data-party|Turn guide|Waiting for a guest proposal/i,
  );
  expect(guide).toMatch(
    /aria-label="Current Goal"[\s\S]*Waiting for a guest proposal\.[\s\S]*Party Location/,
  );
  expect(guide).not.toContain("is leading");
  const pending = renderToStaticMarkup(
    createElement(FieldGuide, {
      view: {
        ...view,
        pending: { id: "inspect", proposalId: "test", label: "Inspect" },
      },
      act: () => {},
    }),
  );
  expect(pending).toContain("Review move");
  expect(pending).not.toContain("Waiting for a guest proposal.");
});

it("links the room icon's accessible name to its hint without adding visible button text", () => {
  const html = renderToStaticMarkup(
    createElement(
      IconButton,
      {
        label: "Pause game",
        hint: "Pause play for everyone.",
      },
      createElement("svg", { "aria-hidden": true }),
    ),
  );
  const id = html.match(/aria-describedby="([^"]+)"/)?.[1];
  expect(html).toContain('aria-label="Pause game"');
  expect(html).toContain('<svg aria-hidden="true"></svg></button>');
  expect(html).toContain('popover="auto"');
  expect(html).toContain(`id="${id}" role="tooltip"`);
  expect(html).toContain("Pause play for everyone.");
});
