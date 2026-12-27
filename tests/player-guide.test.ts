import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FieldGuide } from "../src/app/field-guide";
import { IconButton } from "../src/app/icon-button";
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

const scene = (view: ReturnType<typeof player>) =>
  renderToStaticMarkup(
    createElement(Scene, { view, sidebar: true, act: () => {} }),
  );

it("keeps the goal, map and next step on a player's game screen", () => {
  const view = player(0);
  const main = scene(view);
  expect(main).toMatch(
    /Current goal[\s\S]*Explore the scene[\s\S]*Your turn: choose/,
  );
  // The story starts open beside the map. Everything else waits in a tab.
  expect(main).toMatch(/aria-expanded="true"[^>]*>(?:(?!<\/button>).)*Story/);
  expect(main.match(/aria-expanded="true"/g)).toHaveLength(1);
  for (const tab of ["Story", "Hero", "Party", "Items", "Journey", "Log"])
    expect(main).toContain(`data-tab="${tab}"`);
  expect(main).toContain("data-propose");
  expect(main).not.toContain("Hidden chest");
  expect(main).not.toMatch(/Party inventory|Private scene guide/);
});

it("gives the story the middle of the screen in a scene without a map", () => {
  const view = player(0);
  delete view.sceneMap;
  const main = scene(view);
  expect(main).toContain("game-story");
  expect(main).not.toContain('data-tab="Story"');
  expect(main).not.toContain("Explore the scene");
});

it("shows the map and who is where during a battle", () => {
  const view = player(0);
  view.party!.sheets[0]!.position = "Bridge";
  view.party!.combat = {
    round: 2,
    turn: "Goblin",
    pulse: "",
    zones: ["Bridge · clear", "Gate · Goblin (4 HP)"],
    choices: [],
  };
  const main = scene(view);
  expect(main).toContain("Explore the scene");
  expect(main).toMatch(
    /Battle areas[\s\S]*Bridge[\s\S]*You[\s\S]*Gate[\s\S]*Goblin \(4 HP\)/,
  );
});

it("keeps support actions available when another player leads", () => {
  const main = renderToStaticMarkup(
    createElement(Scene, { view: player(1), sidebar: true, act: () => {} }),
  );
  expect(main).toContain("Hero 1 is choosing a move");
  expect(main).toContain("Help Hero 1");
  expect(main).toContain("Take the lead");
  expect(main).not.toContain("data-propose");
});

it("gives the GM a separate, labelled dialog for each detail", () => {
  const view = project(pkg, initial(pkg), "dm", 0);
  const html = renderToStaticMarkup(
    createElement(FieldGuide, { view, act: () => {} }),
  );
  const dialogs = html.match(/<dialog\b[\s\S]*?<\/dialog>/g) ?? [];
  expect(dialogs).toHaveLength(4);
  for (const title of ["Characters", "Scene map", "Journey", "Action trail"]) {
    const dialog = dialogs.find((item) => item.includes(`>${title}</h2>`))!;
    const label = dialog.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(dialog).toContain(`<h2 id="${label}">${title}</h2>`);
    expect(dialog).not.toContain("<nav");
    expect(dialog).toContain('aria-label="Close"');
  }
});

it("gives the GM party cards and hidden scenery while keeping private guidance in the scene", () => {
  const view = player(1, "dm");
  const guide = renderToStaticMarkup(
    createElement(FieldGuide, { view, act: () => {} }),
  );
  for (const label of [
    "GM",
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
    /Current goal|data-party|Turn guide|Waiting for a player proposal/i,
  );
  expect(guide).toMatch(
    /aria-label="Current Goal"[\s\S]*Waiting for a player proposal\.[\s\S]*Party Location/,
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
  expect(pending).not.toContain("Waiting for a player proposal.");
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

it.each([
  [
    "my turn",
    ["Strike"],
    false,
    /Your turn: choose what Ash does[\s\S]*Strike/,
  ],
  ["another turn", [], false, /Goblin is acting[\s\S]*Wait for your turn/],
  ["a rehearsal", [], true, /Next: play Goblin/],
] as const)(
  "names the next step in a battle on %s",
  (_, moves, rehearsal, text) => {
    const view = player(0);
    view.actions = [];
    view.party!.combat = {
      round: 1,
      turn: moves.length ? "Ash" : "Goblin",
      pulse: "",
      zones: ["Bridge · clear"],
      choices: moves.map((label) => ({ id: label, label })),
    };
    const main = renderToStaticMarkup(
      createElement(Scene, { view, rehearsal, sidebar: true, act: () => {} }),
    );
    expect(main).toMatch(text);
    expect(main).toContain("Round 1");
    expect(main).not.toContain("Propose this move");
  },
);

it("puts a requested roll ahead of the player's other moves", () => {
  const view = player(0);
  view.rollRequest = {
    requestId: crypto.randomUUID(),
    hero: 0,
    dice: [6, 6],
    name: "Ash",
    modifier: 0,
    mine: true,
  };
  const main = renderToStaticMarkup(
    createElement(Scene, { view, sidebar: true, act: () => {} }),
  );
  expect(main).toMatch(/Your turn: roll for the GM[\s\S]*Roll 2d6/);
  expect(main).not.toContain("Propose this move");
});

it("keeps challenge progress in GM view when the last result repeats it", () => {
  const view = player(0, "dm");
  const progress = "Progress 1/5 · Setbacks 0/3";
  view.party!.challenge = progress;
  view.party!.log = progress;
  view.history.at(-1)!.result = "Rope tied. " + progress;
  const main = renderToStaticMarkup(
    createElement(Scene, { view, sidebar: true, act: () => {} }),
  );
  expect(main).toContain(progress);
});
