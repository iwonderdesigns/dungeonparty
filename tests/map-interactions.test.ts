import { expect, it } from "vitest";
import { blankAction, createDraft, draft } from "../src/contracts/adventure";
import { glyphAt } from "../src/contracts/maps";
import { initial, project, resolve } from "../src/engine/game";
import { compile } from "../src/server/compile";

function setup(
  inspection: "advantage" | "required" = "required",
  retry = true,
  takeOnFailure = false,
  fight = false,
  actions: ReturnType<typeof blankAction>[] = [],
) {
  const doc = createDraft(true);
  const scene = doc.scenes[0];
  scene.actions = actions;
  doc.things.push({ id: "wire", name: "Wire spotted", item: false });
  if (actions.length)
    doc.things.push({ id: "latch", name: "Latch found", item: false });
  const successImage = crypto.randomUUID(),
    failureImage = crypto.randomUUID();
  scene.sceneMap!.pieces = [
    {
      ...glyphAt("Painting", 1, 2, "gArt", 2, 1),
      link: { mode: "collect", item: "lens" },
      inspect: {
        ...blankAction(),
        ability: "int",
        skill: "Investigation",
        label: "Examine frame",
        success: "A hidden wire",
        failure: "Dust in your eyes",
        successImage,
        failureImage,
        effect: "wire",
        retry,
        onSuccess: { reveal: "gSecret" },
      },
      collect: {
        ...blankAction(),
        ability: "dex",
        label: "Take painting",
        inspection,
        collectOnFailure: takeOnFailure,
        retry,
        failure: "A dart hits",
        onFailure: { damage: 3, encounter: fight },
      },
    },
    {
      ...glyphAt("Chest", 5, 2, "gSecret"),
      hidden: true,
      inspect: {
        ...blankAction(),
        label: "Lift secret lid",
        success: "A deeper secret",
        onSuccess: { spend: "lens" },
      },
    },
  ];
  const pkg = compile(draft.parse(doc), "test", 1);
  const base = {
    sceneVisit: 1,
    commandId: crypto.randomUUID(),
    observedSeq: "0",
  };
  const ctx = { size: 2, seat: 0 };
  const one = resolve(
    pkg,
    initial(pkg),
    "guest",
    { ...base, type: "recruit", kind: 0 },
    ctx,
  )!;
  const state = resolve(
    pkg,
    one,
    "guest",
    { ...base, type: "recruit", kind: 1 },
    { ...ctx, seat: 1 },
  )!;
  type State = typeof state;
  function view(s: State, seat = 0) {
    return project(pkg, s, "guest", 1, { ...ctx, seat });
  }
  function propose(s: State, action: string, seat = 0) {
    return resolve(
      pkg,
      s,
      "guest",
      { ...base, type: "propose", action },
      { ...ctx, seat },
    );
  }
  function perform(s: State, action: string, ...rolls: number[]) {
    const pending = propose(s, action)!;
    expect(pending).toBeTruthy();
    return resolve(
      pkg,
      pending,
      "dm",
      { ...base, type: "confirm", proposalId: base.commandId },
      { size: 2, roll: () => rolls.shift() ?? 1 },
    )!;
  }
  return {
    pkg,
    state,
    view,
    propose,
    perform,
    successImage,
    failureImage,
    base,
    ctx,
  };
}

it("keeps preview rolls and effects separate from the formatted object outcome", () => {
  const { pkg, state, propose, base, view, perform } = setup();
  function preview(s: typeof state, action: string, roll: number) {
    return resolve(
      pkg,
      propose(s, action)!,
      "dm",
      { ...base, type: "confirm", proposalId: base.commandId },
      { size: 2, roll: () => roll, mapPreview: true },
    )!;
  }
  const found = preview(state, "action0", 20);
  expect(found.history.at(-1)?.result).toContain("Success");
  expect(found.history.at(-1)?.result).not.toContain("A hidden wire");
  expect(view(found).sceneMap!.pieces[0].discovery?.text).toBe("A hidden wire");
  const failed = preview(found, "action1", 1);
  expect(failed.history.at(-1)?.result).toContain("3 damage");
  expect(failed.history.at(-1)?.result).not.toContain("A dart hits");
  expect(view(failed).sceneMap!.pieces[0].interactionResult?.text).toBe(
    "A dart hits",
  );
  expect(perform(state, "action0", 20).history.at(-1)?.result).toContain(
    "A hidden wire",
  );
});

it("keeps inspection outcomes private until confirmation and shares a persistent discovery", () => {
  const {
    pkg,
    state,
    view,
    propose,
    perform,
    successImage,
    failureImage,
    base,
    ctx,
  } = setup();
  const start = view(state);
  expect(start.actions).toEqual([]);
  expect(start.sceneMap!.pieces[0].proposals?.map((a) => a.label)).toEqual([
    "Examine frame",
  ]);
  expect(propose(state, "action0", 1)).toBeNull();
  expect(propose(state, "action1")).toBeNull();
  expect(propose(state, "action2")).toBeNull();
  expect(
    resolve(
      pkg,
      state,
      "guest",
      { ...base, type: "collectMapItem", piece: "gArt" },
      ctx,
    ),
  ).toBeNull();
  for (const snapshot of [start, view(propose(state, "action0")!)]) {
    for (const privateText of [
      successImage,
      failureImage,
      "A hidden wire",
      "Dust in your eyes",
      "Lift secret lid",
    ])
      expect(JSON.stringify(snapshot)).not.toContain(privateText);
  }
  const failed = perform(state, "action0", 1);
  expect(view(failed).history.at(-1)?.failureImage).toBe(failureImage);
  expect(view(failed, 1).history.at(-1)?.inspection).toMatchObject({
    passed: false,
    object: "Painting",
    unlocked: [],
  });
  expect(JSON.stringify(view(failed, 1).history)).not.toContain(
    "A hidden wire",
  );
  expect(JSON.stringify(view(failed))).not.toContain(successImage);
  expect(propose(failed, "action1")).toBeNull();
  const found = perform(failed, "action0", 20);
  expect(found.facts.Wire_spotted).toBe(true);
  expect(propose(found, "action0")).toBeNull();
  const reset = resolve(pkg, found, "dm", {
    ...base,
    type: "resetMapPositions",
  })!;
  const other = view(reset, 1).sceneMap!.pieces;
  expect(other[0].discovery).toEqual({
    text: "A hidden wire",
    image: successImage,
  });
  expect(other[1].id).toBe("gSecret");
  expect(other[0].proposals).toBeUndefined();
  const trapped = perform(reset, "action1", 1);
  expect(trapped.party!.heroes[0]!.hp).toBe(state.party!.heroes[0]!.hp - 3);
  expect(trapped.pack).toEqual([]);
  expect(view(trapped).sceneMap!.pieces[0].interactionResult?.text).toBe(
    "A dart hits",
  );
  const taken = perform(trapped, "action1", 20);
  expect(taken.pack).toEqual(["Spare_lens"]);
  expect(view(taken).sceneMap!.pieces.some((p) => p.id === "gArt")).toBe(false);
  const opened = perform(taken, "action2");
  expect(opened.pack).toEqual([]);
  expect(
    view(opened, 1).history.flatMap((e) =>
      e.inspection ? [e.inspection.passed] : [],
    ),
  ).toEqual([false, true, true]);
});

it("can award an item and trigger a combat trap on failure, with an optional inspection bonus", () => {
  const { state, view, perform } = setup("advantage", false, true, true);
  expect(view(state).sceneMap!.pieces[0].proposals).toHaveLength(2);
  const found = perform(state, "action0", 20);
  expect(view(found).sceneMap!.pieces[0].proposals![0].check).toContain(
    "Best of two",
  );
  const safe = perform(found, "action1", 1, 20);
  expect(safe.party!.combat).toBeUndefined();
  expect(safe.pack).toEqual(["Spare_lens"]);
  const trapped = perform(state, "action1", 1);
  expect(trapped.party!.combat?.hp).toEqual([6, 6]);
  expect(trapped.pack).toEqual(["Spare_lens"]);
  expect(view(trapped).history.at(-1)?.result).toContain("3 damage");
});
it("locks a failed attempt when retries are disabled", () => {
  const { state, perform, propose } = setup("advantage", false);
  expect(propose(perform(state, "action0", 1), "action0")).toBeNull();
  expect(propose(perform(state, "action1", 1), "action1")).toBeNull();
});

it("keeps a chain of confirmed follow-ups with its original object, including failures", () => {
  const { state, pkg, perform, view } = setup("required", true, false, false, [
    {
      ...blankAction(),
      when: "wire",
      label: "Trace the wire",
      success: "It leads to a latch.",
      effect: "latch",
    },
    {
      ...blankAction(),
      when: "latch",
      label: "Turn the latch",
      ability: "dex",
      success: "An envelope slips out.",
      failure: "The latch rattles.",
    },
  ]);
  const act = (s: typeof state, label: string, die = 20) =>
    perform(s, pkg.scenes[0].actions.find((a) => a.label === label)!.id, die);
  const inspected = act(state, "Examine frame");
  const traced = act(inspected, "Trace the wire");
  expect(view(traced, 1).history.at(-1)?.inspection).toMatchObject({
    object: "Painting",
    followUp: true,
    passed: true,
    unlocked: ["Turn the latch"],
  });
  const failed = view(act(traced, "Turn the latch", 1), 1);
  expect(failed.history.at(-1)?.inspection).toMatchObject({
    object: "Painting",
    followUp: true,
    passed: false,
  });
  expect(failed.history.at(-1)?.result).toContain("The latch rattles.");
  expect(JSON.stringify(failed)).not.toContain("An envelope slips out.");
});
