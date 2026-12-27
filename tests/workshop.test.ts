import { readinessIssues } from "../src/server/readiness";
import { it, expect } from "vitest";
import { createDraft, draft } from "../src/contracts/adventure";
import { compile } from "../src/server/compile";
import { initial, resolve, project } from "../src/engine/game";
it.each([true, false])("creator check branches, pass=%s", (pass) => {
  const d = createDraft(true);
  const s = d.scenes[0];
  s.actions[0].ability = "wis";
  const before = crypto.randomUUID(),
    success = crypto.randomUUID();
  s.actions[0].beforeImage = before;
  s.actions[0].successImage = success;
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
  expect(project(pkg, state, "guest", 1, context).actions[0].beforeImage).toBe(
    before,
  );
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
  for (const role of ["guest", "dm"] as const) {
    const pending = project(pkg, state, role, 2, context);
    expect(pending.pending?.beforeImage).toBe(before);
    expect(JSON.stringify(pending)).not.toContain(success);
  }
  state = resolve(
    pkg,
    state,
    "dm",
    { ...envelope, type: "confirm", proposalId: state.pending!.proposalId },
    context,
  )!;
  for (const role of ["guest", "dm"] as const) {
    const resolved = project(pkg, state, role, 3, context);
    expect(resolved.history.at(-1)?.successImage).toBe(
      pass ? success : undefined,
    );
    if (!pass) expect(JSON.stringify(resolved)).not.toContain(success);
  }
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

it.each([
  "Spare_lens",
  "Spare   lens",
  "always",
  "result_roll",
  "constructor",
  "1st",
])("rejects invalid or conflicting item and fact names: %s", (name) => {
  const d = createDraft(true);
  d.things.push({ id: "newFact", name, item: false });
  expect(() => compile(d, crypto.randomUUID(), 1)).toThrow(/Item or fact/);
});

it("keeps image attachments on items and scenes across draft round trips", () => {
  const doc = createDraft(true);
  const scene = crypto.randomUUID();
  const item = crypto.randomUUID();
  doc.scenes[0].image = scene;
  doc.things[0].image = item;
  const saved = draft.parse(JSON.parse(JSON.stringify(doc)));
  const pkg = compile(saved, crypto.randomUUID(), 1);
  expect(pkg.scenes[0].image).toBe(scene);
  expect(pkg.itemImages).toEqual({ Spare_lens: item });
  expect(project(pkg, initial(pkg), "guest", 0).itemImages).toBeUndefined();
  doc.things[0].item = false;
  expect(draft.safeParse(doc).success).toBe(false);
});

it("preserves allowed action glyphs in drafts, choices and GM guidance", () => {
  const d = createDraft(true);
  const action = d.scenes[0].actions[0];
  expect(draft.parse(d).scenes[0].actions[0].glyph).toBeUndefined();
  action.glyph = "search";
  const pkg = compile(
    draft.parse(JSON.parse(JSON.stringify(d))),
    crypto.randomUUID(),
    1,
  );
  const state = resolve(
    pkg,
    initial(pkg),
    "guest",
    {
      type: "recruit",
      kind: 0,
      observedSeq: "0",
      sceneVisit: 1,
      commandId: crypto.randomUUID(),
    },
    { size: 1 },
  )!;
  expect(project(pkg, state, "guest", 1, { size: 1 }).actions[0].glyph).toBe(
    "search",
  );
  expect(project(pkg, state, "dm", 1, { size: 1 }).guide?.[0].glyph).toBe(
    "search",
  );
  expect(
    draft.safeParse({
      ...d,
      scenes: [
        { ...d.scenes[0], actions: [{ ...action, glyph: "unknown" }] },
        ...d.scenes.slice(1),
      ],
    }).success,
  ).toBe(false);
});

it("rehearses unfinished routes without inventing an ending or losing GM notes", () => {
  const d = createDraft(true);
  d.background = "a".repeat(1800);
  d.intro = "i".repeat(1800);
  const first = d.scenes[0];
  first.read = "r".repeat(1800);
  first.secret = "b".repeat(1800);
  const published = compile(d, crypto.randomUUID(), 1);
  expect(published.scenes[0].dm.secret).toBe(
    d.background + "\n\n" + first.secret,
  );
  expect(published.scenes[0].read).toBe(d.intro + "\n\n" + first.read);
  d.scenes = [first];
  first.exits = [
    { label: "Back", to: first.id, when: "" },
    { label: "", to: "", when: "" },
  ];
  const preview = compile(d, crypto.randomUUID(), 1, "rehearsal");
  expect(preview.scenes[0].terminal).toBe(false);
  expect(preview.scenes[0].exits.map((e) => e.label)).toEqual(["Back"]);
  first.exits.pop();
  expect(() => compile(d, crypto.randomUUID(), 1)).toThrow(/connect entry/);
  first.exits[0].to = "missing";
  expect(() => compile(d, crypto.randomUUID(), 1, "rehearsal")).toThrow(
    /existing destination/,
  );
});

it("reports independent corrections with their exact editor targets", () => {
  const d = createDraft(true);
  const scene = d.scenes[0];
  d.title = "";
  d.things[0].name = "";
  scene.read = "";
  scene.actions[0].ability = "wis";
  scene.actions[0].dc = 1.5;
  scene.exits[1].to = "";
  const object = scene.sceneMap!.pieces[0];
  object.link = { item: "absent", mode: "inspect" };
  const before = structuredClone(d);
  const targets = readinessIssues(d, "Rejected").map((issue) => issue.target);
  expect(targets).toEqual(
    expect.arrayContaining([
      { kind: "overview" },
      { kind: "thing", id: d.things[0].id, item: true },
      { kind: "scene", id: scene.id },
      { kind: "action", id: scene.id, index: 0 },
      { kind: "route", id: scene.id, index: 1 },
      { kind: "object", id: scene.id, piece: object.id },
    ]),
  );
  expect(d).toEqual(before);
});
