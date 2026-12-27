import { applyEdits } from "../src/mcp/edits";
import { expect, it } from "vitest";
import { createDraft } from "../src/contracts/adventure";
import { glyphAt, layout, paint, sceneMap } from "../src/contracts/maps";
import { analyzeMap, mapContext } from "../src/mcp/scene-maps";
import copperbell from "../campaigns/bellbringers.json";

it("distinguishes default, missing and customized grids and collects connected story context", () => {
  const d = createDraft(true);
  const [opening, dawn, fallback] = d.scenes;
  dawn.sceneMap = layout();
  delete fallback.sceneMap;
  const context = mapContext(d, dawn.id);
  expect(context.scenes.map((s) => s.status)).toEqual([
    "customized",
    "default",
    "missing",
  ]);
  expect(context.neighbors).toMatchObject([
    { id: opening.id, incoming: [{ when: "lens" }] },
  ]);
  expect(context.neighbors[0].palette?.sprites).toContain("Lamp");
  expect(context.neighbors[0].palette?.sprites).not.toContain("Chest");
  expect(context.things.map((t) => t.id)).toEqual(["lens"]);
  dawn.sceneMap.starts[0].x = 1;
  expect(mapContext(d, opening.id).scenes[1].status).toBe("customized");
});

it("reports divided starts, obstacles and overlaps but ignores concealed objects", () => {
  const m = layout();
  for (let y = 0; y < m.height; y++) paint(m.build, 10, y, 1);
  m.starts[1] = m.starts[0];
  m.pieces.push(
    glyphAt("Table", 11, 12, "gTable", 2),
    glyphAt("Chair", 12, 12, "gChair"),
    { ...glyphAt("Rock", 9, 12, "gSecret"), hidden: true },
  );
  m.starts[5] = { x: 13, y: 12 };
  expect(analyzeMap(m)).toMatchObject({
    splitParty: true,
    blockedStarts: ["H4", "H5"],
    sharedStarts: ["H1", "H2"],
    overlappingObjects: ["gTable", "gChair"],
  });
});

it("checks diagonal proximity around large objects across water, doors and sealed rooms", () => {
  const m = layout();
  m.ground.fill("4".repeat(m.width));
  m.pieces.push(glyphAt("LargeTable", 3, 1, "gTable", 4, 2));
  for (let x = 0; x < m.width; x++) paint(m.build, x, 3, 4);
  expect(analyzeMap(m).unreachableObjects).toEqual(["gTable"]);
  paint(m.build, 7, 3, 2);
  expect(analyzeMap(m).unreachableObjects).toEqual([]);
  paint(m.build, 7, 3, 3);
  expect(analyzeMap(m).unreachableObjects).toEqual(["gTable"]);
  for (const [x, y] of [
    [6, 12],
    [8, 12],
    [7, 11],
    [7, 13],
  ])
    paint(m.build, x, y, 1);
  expect(analyzeMap(m).isolatedStarts).toEqual(["H1"]);
});

it("analyzes the pinned Copperbell grids without mutating them", () => {
  for (const scene of copperbell.scenes) {
    const m = sceneMap.parse(scene.sceneMap);
    const copy = structuredClone(m);
    expect(analyzeMap(m).starts).toHaveLength(6);
    expect(m).toEqual(copy);
  }
});

it("saves reusable artwork once without copying private details or restoring deleted tiles", () => {
  const d = createDraft(true);
  d.customObjects = [];
  const scene = d.entry;
  const map = d.scenes[0].sceneMap!;
  const image = crypto.randomUUID();
  map.pieces.push(
    { ...glyphAt("Custom", 2, 2, "gOld"), symbol: "O" },
    {
      ...glyphAt("Custom", 4, 4, "gNew"),
      name: "Lamp",
      symbol: "L",
      image,
      notes: "Secret",
    },
  );
  const save = { op: "save_custom_object", scene, piece: "gNew" } as const;
  const first = applyEdits(d, [save]).draft;
  expect(first.customObjects).toEqual([
    { id: expect.any(String), name: "Lamp", symbol: "L", image },
  ]);
  expect(first.scenes).toEqual(d.scenes);
  expect(applyEdits(first, [save]).draft.customObjects).toEqual(
    first.customObjects,
  );
  expect(() => applyEdits(d, [{ ...save, piece: "gLens" }])).toThrow(
    "custom map object",
  );
  expect(d.customObjects).toEqual([]);
});
