import { it, expect } from "vitest";
import { createDraft, draft } from "../src/contracts/adventure";
import { compile } from "../src/server/compile";
import { initial, resolve, project } from "../src/engine/game";
it.each([true, false])("creator check branches, pass=%s", (pass) => {
  const d = createDraft(true);
  const s = d.scenes[0];
  s.actions[0].ability = "wis";
  d.things.push({ id: "fog", name: "Fog", item: false });
  s.actions[0].loss = "fog";
  s.exits[1].when = "fog";
  const pkg = compile(d, crypto.randomUUID(), 1);
  const context = { size: 1, roll: (n: number) => (pass ? n : 1) };
  const envelope = {
    observedSeq: "0",
    sceneVisit: 1,
    commandId: crypto.randomUUID(),
  };
  let state = resolve(
    pkg,
    initial(pkg),
    "guest",
    { ...envelope, type: "recruit", kind: 0 },
    context,
  )!;
  expect(
    JSON.stringify(project(pkg, state, "guest", 1, context)),
  ).not.toContain(s.secret);
  state = resolve(
    pkg,
    state,
    "guest",
    { ...envelope, type: "propose", action: "action0" },
    context,
  )!;
  state = resolve(
    pkg,
    state,
    "dm",
    { ...envelope, type: "confirm", proposalId: state.pending!.proposalId },
    context,
  )!;
  const routes = project(pkg, state, "dm", 3, context).exits;
  expect(routes).toHaveLength(1);
  expect(routes[0].index).toBe(pass ? 0 : 1);
  state = resolve(
    pkg,
    state,
    "dm",
    { ...envelope, type: "advance", exit: routes[0].index },
    context,
  )!;
  expect(state.scene).toBe(d.scenes[pass ? 1 : 2].id);
});
it("rejects incomplete or disconnected scenes before hosting", () => {
  expect(() => compile(createDraft(), crypto.randomUUID(), 1)).toThrow(
    /narration/,
  );
  const d = createDraft(true);
  d.scenes[0].exits.pop();
  expect(() => compile(d, crypto.randomUUID(), 1)).toThrow(/connect entry/);
});

it("keeps story positions in workshop drafts only", () => {
  const d = createDraft(true);
  d.storyBackground = crypto.randomUUID();
  d.scenes[0].storyPosition = { x: 250, y: 175 };
  const saved = draft.parse(JSON.parse(JSON.stringify(d)));
  expect(saved.storyBackground).toBe(d.storyBackground);
  expect(JSON.stringify(compile(saved, crypto.randomUUID(), 1))).not.toContain(
    d.storyBackground,
  );
  expect(
    draft.safeParse({ ...d, storyBackground: "../other/map.png" }).success,
  ).toBe(false);
  expect(saved.scenes[0].storyPosition).toEqual(d.scenes[0].storyPosition);
  expect(JSON.stringify(compile(saved, crypto.randomUUID(), 1))).not.toContain(
    "storyPosition",
  );
  d.scenes[0].storyPosition.x = -1;
  expect(draft.safeParse(d).success).toBe(false);
});
