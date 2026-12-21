import { it, expect, describe } from "vitest";
import tower from "../plans/architecture/examples/copperbell.json";
import train from "../plans/architecture/examples/midnight-express.json";
import { parseCampaign } from "../src/engine/content";
import { initial, project, resolve } from "../src/engine/game";
import { command } from "../src/contracts/game";

const base = {
  sceneVisit: 1,
  observedSeq: "0",
  commandId: crypto.randomUUID(),
};
for (const raw of [tower, train])
  describe(raw.id, () => {
    const pkg = parseCampaign(raw);
    const state = initial(pkg);
    const propose = {
      ...base,
      type: "propose",
      action: pkg.scenes[0].actions[0].id,
    } as const;
    const pending = resolve(pkg, state, "guest", propose)!;
    const confirm = {
      ...base,
      type: "confirm",
      proposalId: base.commandId,
    } as const;
    it("revalidates intent and filters exit labels", () => {
      expect(resolve(pkg, state, "dm", propose)).toBeNull();
      expect(resolve(pkg, pending, "guest", confirm)).toBeNull();
      expect(
        resolve(pkg, pending, "dm", { ...base, type: "advance", exit: 0 }),
      ).toBeNull();
      const result = resolve(pkg, pending, "dm", confirm)!;
      expect(result.pack).toEqual(pkg.items);
      expect(Object.values(result.facts)).toEqual([true]);
      expect(resolve(pkg, pending, "dm", confirm)).toEqual(result);
      expect(resolve(pkg, result, "dm", confirm)).toBeNull();
      expect(resolve(pkg, result, "guest", propose)).toBeNull();
      expect(project(pkg, result, "guest", 2).exits).toEqual([
        { index: 0, label: "Continue with the item" },
      ]);
      expect(state).toEqual(initial(pkg));
    });
    it("leaves without spending and rejects stale visits after reset", () => {
      const skipped = resolve(pkg, pending, "dm", {
        ...base,
        type: "advance",
        exit: 1,
      })!;
      expect(skipped.pending).toBeNull();
      expect(skipped.pack).toEqual([]);
      expect(resolve(pkg, skipped, "dm", confirm)).toBeNull();
      const reset = resolve(pkg, skipped, "dm", {
        ...base,
        sceneVisit: 2,
        type: "reset",
      })!;
      expect(resolve(pkg, reset, "guest", propose)).toBeNull();
    });
    it("rejects client outcomes", () =>
      expect(command.safeParse({ ...propose, effects: [] }).success).toBe(
        false,
      ));
  });
it("rolls back a duplicate grant after earlier effects", () => {
  const pkg = parseCampaign(tower);
  const a = pkg.scenes[0].actions[0];
  a.effects.push(a.effects[0]);
  const before = resolve(pkg, initial(pkg), "guest", {
    ...base,
    type: "propose",
    action: a.id,
  })!;
  const copy = structuredClone(before);
  expect(
    resolve(pkg, before, "dm", {
      ...base,
      type: "confirm",
      proposalId: base.commandId,
    }),
  ).toBeNull();
  expect(before).toEqual(copy);
});
it("rejects malformed content before play", () => {
  const s = tower.scenes[0],
    a = s.actions[0];
  for (const change of [
    { entry: "missing" },
    { items: ["constructor"] },
    { items: ["a", "a"] },
    { facts: { prototype: true } },
    { scenes: [s, s] },
    { scenes: [{ ...s, exits: [] }, tower.scenes[1]] },
    {
      scenes: [
        { ...s, exits: [{ ...s.exits[0], to: "missing" }] },
        tower.scenes[1],
      ],
    },
    ...[
      { effects: [{ type: "eval" }] },
      { requires: { all: [] } },
      { requires: { not: { hasItem: "missing" } } },
      { requires: { fact: "liftDisabled", equals: 0 } },
      { requires: { hasItem: "rope", not: { hasItem: "rope" } } },
      { extra: true },
    ].map((patch) => ({
      scenes: [{ ...s, actions: [{ ...a, ...patch }] }, tower.scenes[1]],
    })),
  ])
    expect(() => parseCampaign({ ...tower, ...change })).toThrow();
});
