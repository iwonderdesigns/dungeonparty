import { expect, it } from "vitest";
import { applyEdits, operation } from "../src/mcp/edits";
import { review, artwork } from "../src/mcp/review";
import { blankAction, createDraft } from "../src/contracts/adventure";

it("preserves untouched art and notes and rejects a partial batch", () => {
  const d = createDraft(true),
    scene = d.entry;
  const asset = crypto.randomUUID();
  d.scenes[0].actions[0].beforeImage = asset;
  d.scenes[0].actions[0].onSuccess = { damage: 3 };
  const out = applyEdits(d, [
    {
      op: "upsert_action",
      scene,
      index: 0,
      changes: { label: "Look down", onSuccess: { encounter: true } },
    },
  ]).draft;
  expect(out.scenes[0].actions[0]).toMatchObject({
    beforeImage: asset,
    onSuccess: { damage: 3, encounter: true },
  });
  expect(out.scenes[0].secret).toEqual(d.scenes[0].secret);
  expect(() =>
    applyEdits(d, [
      { op: "update_adventure", title: "Should roll back" },
      { op: "remove_element", kind: "thing", key: "lens" },
    ]),
  ).toThrow(/lens/);
  expect(d.title).toBe("The Last Beacon");
  expect(() => operation.parse({ op: "host" })).toThrow();
});
it("edits a grid with linked inspect and collect actions, fog, pins and artwork", () => {
  const d = createDraft(true),
    scene = d.entry,
    asset = crypto.randomUUID();
  const { draft: out } = applyEdits(d, [
    { op: "configure_scene_map", scene, resetTo: "Blank" },
    {
      op: "paint_map",
      scene,
      strokes: [
        { x: 0, y: 0, end: { x: 4, y: 4 }, filled: true, tile: "Stone" },
        { x: 0, y: 2, end: { x: 3, y: 2 }, tile: "Wall" },
      ],
    },
    {
      op: "upsert_map_piece",
      scene,
      piece: "gKey",
      changes: {
        x: 3,
        y: 4,
        sprite: "Chest",
        link: { mode: "collect", item: "lens" },
        inspect: { ...blankAction(), label: "Peek" },
        collect: { ...blankAction(), label: "Take" },
      },
    },
    { op: "update_story_map", positions: [{ scene, x: 200, y: 100 }] },
    {
      op: "upsert_fog_region",
      region: {
        name: "Beach",
        polygon: [
          { x: 1, y: 2 },
          { x: 400, y: 1 },
          { x: 221, y: 155 },
        ],
        trigger: "enter",
        scenes: [scene],
      },
    },
    {
      op: "attach_artwork",
      asset,
      slot: "successImage",
      scene,
      piece: "gKey",
      interaction: "inspect",
    },
    { op: "attach_artwork", asset, slot: "storyBackground" },
  ]);
  expect(out.scenes[0].sceneMap?.ground[3]).toMatch(/^22222/);
  expect(out.scenes[0].sceneMap?.build[2]).toMatch(/^1111/);
  expect(out.scenes[0].storyPosition?.x).toBe(200);
  expect(out.scenes[0].sceneMap?.pieces[0].inspect?.successImage).toBe(asset);
  expect(artwork(out).size).toBe(1);
  expect(review(out, crypto.randomUUID(), 2).issues).toEqual([]);
  expect(() =>
    applyEdits(out, [
      { op: "upsert_map_piece", scene, piece: "gKey", changes: { x: 52 } },
    ]),
  ).toThrow();
  expect(() =>
    applyEdits(out, [
      { op: "paint_map", scene, strokes: [{ x: 0, y: 40, tile: "Door" }] },
    ]),
  ).toThrow();
});
it("reports unreachable branches, missing artwork and disconnected conditions", () => {
  const d = createDraft(true);
  d.scenes[0].actions = [];
  const result = review(d, crypto.randomUUID(), 2, ["missing"]);
  expect(result.valid).toBe(false);
  expect(result.issues.some((i) => i.target === "missing")).toBe(true);
  expect(result.issues.some((i) => i.message.includes("obtain lens"))).toBe(
    true,
  );
  expect(result.issues.some((i) => i.message.includes("unreachable"))).toBe(
    true,
  );
});
