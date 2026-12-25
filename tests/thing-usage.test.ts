import { expect, it } from "vitest";
import { blankAction, createDraft } from "../src/contracts/adventure";
import { thingUsage } from "../src/app/adventures/thing-usage";

it("tracks rewards and route requirements by ID across renames", () => {
  const draft = createDraft(true);
  draft.things[0].name = "New lens";
  expect(thingUsage(draft).get("lens")).toEqual([
    {
      sceneId: draft.scenes[0].id,
      scene: "The lighthouse",
      role: "Given",
      target: { kind: "action", index: 0 },
      source: "Search the stairs",
    },
    {
      sceneId: draft.scenes[0].id,
      scene: "The lighthouse",
      role: "Required for route",
      target: { kind: "route", index: 0 },
      source: "Light the beacon",
    },
  ]);
});

it("tracks linked objects, inspection and collection outcomes, including inactive references", () => {
  const draft = createDraft(true);
  draft.things.push({ id: "seen", name: "Seen", item: false });
  const piece = draft.scenes[0].sceneMap!.pieces[2];
  piece.link = { item: "lens", mode: "collect" };
  piece.inspect = {
    ...blankAction(),
    ability: "wis",
    effect: "seen",
    onFailure: { spend: "lens" },
  };
  piece.collect = { ...blankAction(), when: "seen", loss: "seen" };
  const uses = thingUsage(draft);
  expect(uses.get("lens")?.slice(2)).toEqual([
    {
      sceneId: draft.scenes[0].id,
      scene: "The lighthouse",
      role: "Collectible",
      target: { kind: "piece", piece: piece.id },
      source: "Beacon",
    },
    {
      sceneId: draft.scenes[0].id,
      scene: "The lighthouse",
      role: "Spent on failure",
      target: { kind: "inspect", piece: piece.id },
      source: "Inspect Beacon",
    },
  ]);
  expect(uses.get("seen")?.map((use) => use.role)).toEqual([
    "Set on success",
    "Required",
    "Inactive · Set on failure",
  ]);
  expect(uses.has("")).toBe(false);
});

it("shows an action award once with its map object and keeps other scenes separate", () => {
  const draft = createDraft(true);
  const [scene, other] = draft.scenes;
  scene.exits = [];
  scene.actions[0].ability = "wis";
  scene.sceneMap!.pieces[2].link = { item: "lens", mode: "action" };
  const display = other.sceneMap!.pieces[0];
  display.link = { item: "lens", mode: "inspect" };
  const uses = thingUsage(draft).get("lens");
  expect(uses).toEqual([
    {
      sceneId: scene.id,
      scene: scene.name,
      role: "Given on success",
      source: "Search the stairs",
      target: { kind: "action", index: 0 },
      objects: [{ id: scene.sceneMap!.pieces[2].id, name: "Beacon" }],
    },
    {
      sceneId: other.id,
      scene: other.name,
      role: "Shown on map",
      target: { kind: "piece", piece: display.id },
      source: display.name,
    },
  ]);
  scene.actions = [];
  expect(thingUsage(draft).get("lens")?.[0].role).toBe("Missing reward action");
});
