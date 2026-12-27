import { expect, it } from "vitest";
import { regionCorner } from "../src/app/adventures/vertex-handles";
import { createDraft, draft } from "../src/contracts/adventure";
import { arrive, atlasView, layoutFor } from "../src/engine/fog";
import { compile } from "../src/server/compile";
import type { Region } from "../src/contracts/fog";

const polygon = [
  { x: 0, y: 0 },
  { x: 620, y: 0 },
  { x: 620, y: 240 },
  { x: 0, y: 240 },
];
const region = (trigger: Region["trigger"], ...scenes: string[]): Region => ({
  name: "Coast",
  polygon,
  trigger,
  scenes,
});

it("reveals on either linked scene and completes terminal scenes on arrival", () => {
  const regions = [
    region("start"),
    region("enter", "b", "c"),
    region("complete", "a"),
    region("complete", "d"),
    region("manual"),
  ];
  const opening = arrive(regions, "a", false);
  expect(opening.visible).toEqual([true, false, false, false, false]);
  for (const next of ["b", "c"]) {
    const step = arrive(regions, next, false, opening, "a");
    expect(step.visible).toEqual([true, true, true, false, false]);
    const end = arrive(regions, "d", true, step, next);
    expect(end.visible).toEqual([true, true, true, true, false]);
  }
  expect(opening.visible).toEqual([true, false, false, false, false]);
});

it("keeps discovered pins private under fog and shows only travelled paths", () => {
  const d = createDraft(true);
  d.regions = [region("start"), region("manual")];
  const layout = layoutFor(d);
  const start = arrive(d.regions, d.entry, false);
  const next = d.scenes[1].id;
  const path = [d.entry, next];
  const end = arrive(d.regions, next, true, start, d.entry);
  expect(atlasView(layout, start, [d.entry], false).pins).toHaveLength(1);
  const guest = atlasView(layout, end, path, false);
  expect(guest.pins).toHaveLength(2);
  expect(guest.paths).toHaveLength(1);
  expect(JSON.stringify(guest)).not.toContain(d.scenes[2].name);
  expect(
    atlasView(layout, { ...end, visible: [false, true] }, path, false).pins,
  ).toEqual(guest.pins);
  const hidden = { ...end, visible: [false, false] };
  expect(atlasView(layout, hidden, path, false)).toMatchObject({
    pins: [],
    paths: [],
  });
  expect(atlasView(layout, hidden, path, true).pins).toHaveLength(3);
});

it("rejects malformed regions and unresolved triggers before hosting", () => {
  const d = createDraft(true);
  d.regions = [region("enter", "missing")];
  expect(() => compile(d, crypto.randomUUID(), 1)).toThrow(/Choose a scene/);
  d.regions[0].polygon = [
    { x: 1, y: 2 },
    { x: 2, y: 3 },
  ];
  expect(draft.safeParse(d).success).toBe(false);
  d.regions[0].polygon = [...polygon, { x: -1, y: 1 }];
  expect(draft.safeParse(d).success).toBe(false);
});

it("snaps fog edges to all eight directions and keeps diagonals inside the map", () => {
  const anchor = { x: 50, y: 50 };
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const snap = (dx: number, dy: number) =>
        regionCorner({ x: 50 + sx * dx, y: 50 + sy * dy }, 100, 100, anchor);
      expect(snap(30, 12)).toEqual({ x: 50 + sx * 30, y: 50 });
      expect(snap(12, 30)).toEqual({ x: 50, y: 50 + sy * 30 });
      expect(snap(30, 14)).toEqual({ x: 50 + sx * 22, y: 50 + sy * 22 });
    }
  expect(regionCorner({ x: 117, y: 78 }, 100, 100, { x: 90, y: 50 })).toEqual({
    x: 100,
    y: 60,
  });
  expect(regionCorner({ x: 34.8, y: 27.4 }, 100, 100)).toEqual({
    x: 35,
    y: 27,
  });
});
