import { expect, it } from "vitest";
import story from "../campaigns/bellbringers.json";
import { command, type Command, type Role } from "../src/contracts/game";
import { parseCampaign } from "../src/engine/content";
import { initial, project, resolve } from "../src/engine/game";
import { partyState, rerollStats } from "../src/engine/party";
import { simulate } from "../src/server/publishing/practice";

const pkg = parseCampaign(story);
type Intent<C = Command> = C extends Command
  ? Omit<C, "observedSeq" | "sceneVisit" | "commandId">
  : never;
function table(size: number) {
  let state = initial(pkg),
    seq = 0;
  function move(role: Role, body: Intent, high = true, seat?: number) {
    const result = resolve(
      pkg,
      state,
      role,
      {
        ...body,
        observedSeq: String(seq),
        sceneVisit: state.visit,
        commandId: crypto.randomUUID(),
      },
      { size, seat, roll: (n) => (high ? n : 1) },
    );
    if (!result)
      throw Error("Rejected " + JSON.stringify(body) + " at " + state.scene);
    state = result;
    seq++;
  }
  function act(action: string, high = true) {
    move("guest", { type: "propose", action });
    move(
      "dm",
      { type: "confirm", proposalId: state.pending!.proposalId },
      high,
    );
  }
  function advance() {
    const exit = project(pkg, state, "dm", seq, { size }).exits[0];
    move("dm", { type: "advance", exit: exit.index });
  }
  function resume() {
    const copy = JSON.parse(JSON.stringify(state));
    state = { ...copy, party: partyState.parse(copy.party) };
  }
  for (let i = size - 1; i >= 0; i--)
    move("guest", { type: "recruit", kind: i }, true, i);
  expect(() =>
    move("guest", { type: "propose", action: "volunteer" }, true, 1),
  ).toThrow();
  act("volunteer");
  advance();
  return {
    move,
    act,
    advance,
    resume,
    get state() {
      return state;
    },
    get view() {
      return project(pkg, state, "guest", seq, { size });
    },
  };
}
for (const size of [1, 3, 6]) {
  it(size + " heroes resume at 3/1 and keep all promises", () => {
    const t = table(size);
    t.act("trade");
    t.act("track");
    t.act("borrow");
    t.advance();
    t.act("sunUp");
    t.act("send");
    t.act("rig");
    t.act("job0");
    t.act("job1", false);
    t.act("job2");
    t.move("guest", { type: "propose", action: "job3" });
    t.resume();
    expect(t.state.party).toMatchObject({ progress: 3, setbacks: 1 });
    expect(t.state.facts.kit).toBe(true);
    t.move("dm", { type: "confirm", proposalId: t.state.pending!.proposalId });
    expect(t.state.facts.kit).toBe(false);
    expect(() => t.act("job3")).toThrow();
    t.act("job4");
    t.advance();
    t.act("askearly");
    t.act("wedge");
    t.advance();
    t.act("deliver");
    t.act("lever");
    t.act("key");
    t.advance();
    expect(JSON.stringify(t.view)).not.toContain("apprentice");
    t.act("basin");
    t.advance();
    t.act("returnRope");
    t.act("returnwedge");
    t.advance();
    expect(t.view.terminal).toBe(true);
    expect(t.view.updates).toEqual([
      "The lift hums again. Every promise is kept.",
    ]);
  });
  it(size + " heroes fail forward, pause at the loft and trade", () => {
    const t = table(size);
    t.act("lift", false);
    t.advance();
    if (size > 1) t.move("guest", { type: "help", index: 1 }, true, 1);
    for (let i = 0; i < 3; i++) t.act("job" + i, false);
    expect(t.state.facts.late).toBe(true);
    t.advance();
    expect(() => t.act("askearly")).toThrow();
    t.advance();
    t.act("lever");
    t.act("key");
    t.advance();
    t.act("bargain", false);
    t.resume();
    expect(t.view.exits).toHaveLength(0);
    expect(t.view.terminal).toBe(false);
    t.act("basin");
    t.advance();
    t.advance();
    expect(t.view.terminal).toBe(true);
  });
  for (const rescue of [false, true])
    it(
      size + " heroes resolve combat by " + (rescue ? "rescue" : "objective"),
      () => {
        const t = table(size);
        t.act("borrow");
        t.advance();
        t.advance();
        t.act("fold");
        t.act("wax");
        t.advance();
        t.act("fight");
        expect(t.view.history.at(-1)?.rolls?.[0]).toMatchObject({
          kind: "initiative",
          dice: Array.from({ length: size * 2 }, () => ({
            sides: 20,
            value: 20,
            label: expect.any(String),
          })),
        });
        t.resume();
        expect(t.state.party!.combat!.hp).toHaveLength(size);
        for (let i = 0; i < 150 && t.state.party!.combat; i++) {
          const c = t.state.party!.combat!,
            actor = c.order[c.turn];
          if (actor >= size) t.move("dm", { type: "battle", choice: "enemy" });
          else if (rescue)
            t.move("guest", { type: "battle", choice: "guard" }, true, actor);
          else {
            expect(() =>
              t.move(
                "guest",
                { type: "battle", choice: "objective" },
                true,
                size === 1 ? 1 : (actor + 1) % size,
              ),
            ).toThrow();
            t.move("guest", { type: "battle", choice: "move1" }, true, actor);
            t.move(
              "guest",
              { type: "battle", choice: "objective" },
              true,
              actor,
            );
          }
        }
        expect(t.state.facts[rescue ? "rescued" : "clear"]).toBe(true);
        t.advance();
        t.act("basin");
        t.advance();
        t.act("returnwax");
        t.advance();
        expect(t.view.updates).toHaveLength(rescue ? 2 : 1);
      },
    );
}
it("runs both strategies from the first turn without changing the checkpoint", () => {
  const state = initial(pkg);
  const result = simulate(pkg, state);
  expect(result.accept.result).toBe("finished");
  expect(result.skip.result).toBe("finished");
  expect(state).toEqual(initial(pkg));
});

it("does not stack help and tracks or spend an unused repair kit", () => {
  const t = table(3);
  t.act("track");
  t.advance();
  t.act("sunUp");
  t.act("send");
  t.move("guest", { type: "help", index: 1 }, true, 1);
  t.act("job0");
  expect(t.state.party?.log).toContain("d20 20 or 20");
  expect(t.view.history.at(-1)?.rolls).toMatchObject([
    {
      kind: "check",
      passed: true,
      dice: [
        { sides: 20, value: 20 },
        { sides: 20, value: 20 },
      ],
    },
  ]);
  expect(t.state.party?.helper).toBeNull();
  expect(t.state.facts.tracks).toBe(false);
  t.move("guest", { type: "help", index: 2 }, true, 2);
  t.act("job3");
  expect(t.state.facts.kit).toBe(true);
  expect(t.state.party?.used).toEqual(["job0", "job3"]);
});
it("rejects missing jobs, invalid roll types and undeclared inventory costs", () => {
  const bad = structuredClone(story);
  bad.scenes[2].challenge!.target = 10;
  expect(() => parseCampaign(bad)).toThrow(/distinct jobs/);
  const illegal = structuredClone(pkg);
  Object.assign(illegal.scenes[1].actions[0].check!, { ability: "unknown" });
  expect(() => parseCampaign(illegal)).toThrow();
  const cost = structuredClone(story);
  Object.assign(cost.scenes[0].actions[0].effects[0], {
    type: "spendItem",
    item: "missing",
  });
  expect(() => parseCampaign(cost)).toThrow();
});

it("projects discovered locations, live character sheets and public outcomes only", () => {
  const t = table(3);
  expect(t.view.route.map((p) => p.name)).toEqual([
    "Copperbell Inn",
    "Bell tower",
  ]);
  expect(t.view.party?.sheets[0]).toMatchObject({
    name: "Fighter",
    hp: 12,
    maximum: 12,
    ac: 16,
    stats: { str: 3 },
    potion: true,
  });
  const dm = project(pkg, t.state, "dm", 0);
  expect(dm.guide?.find((a) => a.id === "track")?.check).toContain("d20 + 3");
  expect(t.view.guide).toBeUndefined();
  expect(t.view.actions.every((a) => a.hint)).toBe(true);
  for (const s of pkg.scenes)
    expect(JSON.stringify(t.view)).not.toContain(s.dm.secret);
  expect(JSON.stringify(t.view)).not.toContain("Mill loft");
  const before = t.view.history.length;
  t.act("track", false);
  expect(t.view.history).toHaveLength(before + 1);
  expect(t.view.history.at(-1)?.rolls).toMatchObject([
    {
      kind: "check",
      dice: [{ sides: 20, value: 1 }],
      passed: false,
      total: 4,
      dc: 12,
      text: expect.stringContaining("Rain washes"),
    },
  ]);
  expect(JSON.stringify(t.view.history)).not.toContain("Dry stepping stones");
  expect(t.view.history.at(-1)?.result).toContain("Rain washes");
  t.act("trade");
  expect(t.view.history.at(-1)?.result).toContain("Spent crust");
  t.move("guest", { type: "propose", action: "borrow" });
  t.advance();
  t.resume();
  expect(t.view.history.at(-1)?.result).toContain("Cancelled");
  expect(t.view.history.at(-1)?.result).toContain("Broken bridge");
  expect(t.view.history).toEqual(project(pkg, t.state, "dm", 0).history);
  expect(t.view.pack).not.toContain("rope");
  t.move("dm", { type: "reset" });
  expect(t.view.route).toHaveLength(1);
  expect(t.view.history).toEqual([]);
  expect(t.view.party?.sheets).toEqual([]);
});

it("keeps every inspection and its status private during a pending check and after failure", () => {
  const t = table(3);
  t.move("guest", { type: "propose", action: "track" });
  const dm = project(pkg, t.state, "dm", 5);
  const points = pkg.scenes[1].dm.discoveries!;
  expect(dm.discoveries).toHaveLength(points.length);
  expect(dm.discoveries?.filter((p) => p.related).map((p) => p.title)).toEqual([
    "Grooves on the sill",
  ]);
  expect(dm.ruling?.success).toContain("Dry stepping stones");
  expect(dm.ruling?.failure).toContain("Rain washes");
  expect(dm.guide?.length).toBeGreaterThan(1);
  for (const point of points)
    for (const text of [point.truth, point.cue, point.trigger])
      expect(JSON.stringify(t.view)).not.toContain(text);
  expect(t.view.ruling).toBeUndefined();
  expect(t.view.discoveries).toBeUndefined();
  expect(JSON.stringify(t.view)).not.toContain("Dry stepping stones");
  t.move(
    "dm",
    { type: "confirm", proposalId: t.state.pending!.proposalId },
    false,
  );
  expect(project(pkg, t.state, "dm", 6).discoveries?.[0].status).toBe(
    "Prints washed away",
  );
  expect(JSON.stringify(t.view.history)).not.toContain(points[0].truth);
  expect(t.view.history.at(-1)?.result).toContain("Rain washes");
});
it("rejects dangling discovery actions and state conditions", () => {
  const bad = structuredClone(story);
  bad.scenes[0].dm.discoveries[0].actions = ["unknown"];
  expect(() => parseCampaign(bad)).toThrow(/local action/);
  const other = structuredClone(story);
  Object.assign(other.scenes[0].dm.discoveries[0].states[0].when, {
    fact: "undeclared",
  });
  expect(() => parseCampaign(other)).toThrow(/declared fact/);
});

it("keeps class strengths and applies rerolls to the preview and actual check", () => {
  const t = table(1);
  const base = pkg.heroes![0].stats;
  const stats = rerollStats(base, () => 1);
  expect(stats.str).toBe(3);
  expect(stats.wis).toBe(0);
  expect(Object.values(stats).sort()).toEqual(Object.values(base).sort());
  expect(rerollStats(base, (n) => n)).not.toEqual(base);
  t.state.party!.heroes[0]!.stats = stats;
  t.resume();
  expect(t.view.actions.find((a) => a.id === "track")?.check).toContain(
    "d20 + 2",
  );
  t.act("track", false);
  expect(t.state.party!.log).toContain("3 vs DC 12");
});

it("lets supporting players read public lead options without proposal authority", () => {
  const t = table(3);
  const guest = (seat: number) =>
    project(pkg, t.state, "guest", 5, { size: 3, seat });
  expect(guest(1).leadMoves).toEqual(guest(0).actions);
  expect(guest(1).actions).toEqual([]);
  expect(guest(1).guide).toBeUndefined();
  expect(guest(1).discoveries).toBeUndefined();
  expect(() =>
    t.move("guest", { type: "propose", action: "track" }, true, 1),
  ).toThrow();
  t.move("guest", { type: "lead", index: 1 }, true, 1);
  expect(guest(1).leadMoves).toBeUndefined();
  expect(guest(0).leadMoves).toEqual(guest(1).actions);
  t.move("guest", { type: "propose", action: "track" }, true, 1);
  expect(guest(0).leadMoves).toBeUndefined();
});

it("records both damage dice on a critical hit and skips moves without rolls", () => {
  const t = table(1);
  t.act("borrow");
  t.advance();
  t.advance();
  t.act("fold");
  t.act("wax");
  t.advance();
  t.act("fight");
  t.move("guest", { type: "battle", choice: "move1" }, true, 0);
  expect(t.view.history.at(-1)?.rolls).toBeUndefined();
  t.move("guest", { type: "battle", choice: "attack0" }, true, 0);
  expect(t.view.history.at(-1)?.rolls).toMatchObject([
    {
      kind: "attack",
      passed: true,
      dice: [
        { sides: 20, value: 20 },
        { sides: 8, value: 8 },
        { sides: 8, value: 8 },
      ],
    },
  ]);
});

it("lets only the chosen player roll the dice the GM asked for", () => {
  const t = table(3);
  const before = t.view.history.length;
  const ask: Intent = {
    type: "requestRoll",
    hero: 1,
    ability: "wis",
    dc: 21,
    dice: [6, 6, 8],
    reason: "Listen at the door",
  };
  expect(() => t.move("guest", ask, true, 1)).toThrow();
  t.move("dm", ask);
  // One request at a time, and asking is not an outcome.
  expect(() => t.move("dm", ask)).toThrow();
  expect(t.view.history).toHaveLength(before);
  const request = t.state.rollRequest!;
  const roll = { type: "roll", requestId: request.requestId } as const;
  const view = (role: Role, seat?: number) =>
    project(pkg, t.state, role, 0, { seat, size: 3 }).rollRequest;
  expect(view("guest", 1)).toMatchObject({ mine: true, dice: [6, 6, 8] });
  expect(view("guest", 0)?.mine).toBe(false);
  expect(view("dm")?.mine).toBe(false);
  expect(() => t.move("guest", roll, true, 0)).toThrow();
  expect(() => t.move("dm", roll)).toThrow();
  expect(() =>
    t.move("guest", { ...roll, requestId: crypto.randomUUID() }, true, 1),
  ).toThrow();
  t.move("guest", roll, true, 1);
  const modifier = view("dm")?.modifier ?? pkg.heroes![1].stats.wis;
  const total = 20 + modifier;
  expect(t.state.rollRequest).toBeNull();
  expect(t.view.history.at(-1)).toMatchObject({
    action: "Listen at the door",
    rolls: [
      {
        kind: "request",
        skill: "Wisdom",
        dice: [
          { sides: 6, value: 6 },
          { sides: 6, value: 6 },
          { sides: 8, value: 8 },
        ],
        dc: 21,
        total,
        passed: total >= 21,
      },
    ],
  });
  expect(t.view.history.at(-1)?.result).toContain("2d6 + 1d8 (6, 6, 8)");
  expect(() => t.move("guest", roll, true, 1)).toThrow();
});

it("totals a requested roll without a stat or DC and lets the GM cancel", () => {
  const t = table(1);
  const ask: Intent = { type: "requestRoll", hero: 0, dice: [20, 4] };
  t.move("dm", ask);
  const requestId = t.state.rollRequest!.requestId;
  expect(() => t.move("guest", { type: "cancelRoll", requestId })).toThrow();
  t.move("dm", { type: "cancelRoll", requestId });
  expect(t.state.rollRequest).toBeNull();
  t.move("dm", ask);
  t.move("guest", { type: "roll", requestId: t.state.rollRequest!.requestId });
  const [event] = t.view.history.at(-1)!.rolls!;
  expect(event.total).toBe(24);
  expect(event.passed).toBeUndefined();
  // An open request does not follow the party into the next scene.
  t.act("borrow");
  t.move("dm", ask);
  t.advance();
  expect(t.state.rollRequest).toBeNull();
});

it("limits a requested roll to twelve supported dice", () => {
  const parse = (dice: number[]) =>
    command.safeParse({
      type: "requestRoll",
      hero: 0,
      dice,
      commandId: crypto.randomUUID(),
      observedSeq: "1",
      sceneVisit: 1,
    }).success;
  expect(parse(Array(12).fill(6))).toBe(true);
  expect(parse(Array(13).fill(6))).toBe(false);
  expect(parse([])).toBe(false);
  expect(parse([7])).toBe(false);
});
