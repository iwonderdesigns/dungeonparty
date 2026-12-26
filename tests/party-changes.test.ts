import { expect, it } from "vitest";
import story from "../campaigns/bellbringers.json";
import type { Command } from "../src/contracts/game";
import { parseCampaign } from "../src/engine/content";
import { initial, project, resolve } from "../src/engine/game";

const pkg = parseCampaign(story);
type State = ReturnType<typeof initial>;
const base = {
  observedSeq: "0",
  commandId: crypto.randomUUID(),
  sceneVisit: 1,
};
function dismiss(state: State, index: number, seat?: number) {
  const c: Command = { ...base, type: "dismiss", index };
  return resolve(pkg, state, "guest", c, { seat });
}
function party(size: number) {
  let state = initial(pkg);
  for (let kind = 0; kind < size; kind++)
    state = resolve(pkg, state, "guest", { ...base, type: "recruit", kind })!;
  return state;
}

it("keeps the lead, helper and map positions with their heroes", () => {
  const state = party(4);
  state.party!.lead = 2;
  state.party!.helper = 3;
  state.maps[state.scene] = {
    chest: { hidden: false },
    hero0: { x: 1, y: 1 },
    hero1: { x: 2, y: 2 },
    hero3: { x: 4, y: 4 },
  };
  const next = dismiss(state, 1)!;
  expect(next.party!.heroes.map((h) => h!.kind)).toEqual([0, 2, 3]);
  expect(next.party).toMatchObject({ lead: 1, helper: 2 });
  expect(next.maps[state.scene]).toEqual({
    chest: { hidden: false },
    hero0: { x: 1, y: 1 },
    hero2: { x: 4, y: 4 },
  });
  expect(next.history.at(-1)).toMatchObject({ action: "Left the party" });
  expect(state.party!.heroes).toHaveLength(4);
});

it("returns the lead to the first hero when the lead leaves", () => {
  const state = party(3);
  state.party!.lead = 2;
  state.party!.helper = 0;
  expect(dismiss(state, 2)!.party).toMatchObject({ lead: 0, helper: null });
  const empty = dismiss(party(1), 0)!;
  expect(empty.party!.heroes).toEqual([]);
  expect(project(pkg, empty, "guest", 1).party!.ready).toBe(false);
});

it("refuses to remove heroes in rooms, for the GM and once play moves on", () => {
  const state = party(3);
  expect(project(pkg, state, "guest", 1).party!.canRemove).toBe(true);
  expect(
    project(pkg, state, "guest", 1, { seat: 0, size: 3 }).party!.canRemove,
  ).toBe(false);
  expect(dismiss(state, 0, 0)).toBeNull();
  expect(dismiss(state, 3)).toBeNull();
  expect(
    resolve(pkg, state, "dm", { ...base, type: "dismiss", index: 0 }),
  ).toBeNull();
  const pending = {
    ...state,
    pending: { action: "volunteer", proposalId: base.commandId },
  };
  expect(dismiss(pending, 0)).toBeNull();
  const later = { ...state, scene: pkg.scenes[1].id };
  expect(dismiss(later, 0)).toBeNull();
  expect(project(pkg, later, "guest", 1).party!.canRemove).toBe(false);
});
