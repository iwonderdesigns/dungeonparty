import { sceneMap } from "../contracts/maps";
import { z } from "zod";
import { archetype, challenge, check, encounter } from "./party";
import { id } from "../contracts/game";

type Condition =
  | { all: Condition[] }
  | { not: Condition }
  | { hasItem: string }
  | { fact: string; equals: boolean };
function predicate(depth = 1): z.ZodType<Condition> {
  if (depth > 8) return z.never();
  const child = predicate(depth + 1);
  return z.union([
    z.strictObject({ all: z.array(child).min(1) }),
    z.strictObject({ not: child }),
    z.strictObject({ hasItem: id }),
    z.strictObject({ fact: id, equals: z.boolean() }),
  ]);
}
const requires = predicate();
const copy = z.string().trim().min(1).max(2000);
const effect = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("spendItem"), item: id }),
  z.strictObject({ type: z.literal("givePartyItem"), item: id }),
  z.strictObject({ type: z.literal("setFact"), fact: id, value: z.boolean() }),
]);
const action = z.strictObject({
  id,
  label: copy,
  hint: copy.optional(),
  requires,
  resolution: z.strictObject({ type: z.literal("partyConfirmation") }),
  check: check.optional(),
  failure: z.array(effect).min(1).max(32).optional(),
  successText: copy.optional(),
  failureText: copy.optional(),
  progress: z.literal(true).optional(),
  fight: z.literal(true).optional(),
  effects: z.array(effect).max(32),
});
const scene = z.strictObject({
  sceneMap: sceneMap.optional(),
  id,
  read: copy,
  illustration: z
    .strictObject({
      asset: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
      alt: z.string().trim().min(1).max(400),
      width: z.int().min(1).max(8192),
      height: z.int().min(1).max(8192),
    })
    .optional(),
  goal: copy.optional(),
  location: z
    .strictObject({
      name: z.string().trim().min(1).max(70),
      x: z.int().min(6).max(94),
      y: z.int().min(10).max(90),
    })
    .optional(),
  challenge: challenge.optional(),
  encounter: encounter.optional(),
  updates: z
    .array(z.strictObject({ requires, text: copy }))
    .max(20)
    .optional(),
  dm: z.strictObject({
    secret: copy.optional(),
    discoveries: z
      .array(
        z.strictObject({
          title: copy,
          cue: copy,
          truth: copy,
          trigger: copy,
          actions: z.array(id).max(50),
          states: z
            .array(z.strictObject({ when: requires, status: copy }))
            .max(12),
        }),
      )
      .max(20)
      .optional(),
  }),
  terminal: z.boolean().optional(),
  actions: z.array(action).max(50),
  exits: z.array(z.strictObject({ label: copy, to: id, requires })),
});
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  version: copy,
  title: copy,
  entry: id,
  heroes: z.array(archetype).min(1).max(12).optional(),
  startingPack: z.array(id).max(12).optional(),
  items: z.array(id),
  facts: z.record(id, z.boolean()),
  scenes: z.array(scene).min(1).max(100),
});
export type Campaign = z.infer<typeof schema>;

export function parseCampaign(raw: unknown): Campaign {
  if (new TextEncoder().encode(JSON.stringify(raw)).length > 1048576)
    throw Error("Reduce package to 1 MiB");
  const pkg = schema.parse(raw);
  function unique(ids: string[], path: string) {
    if (new Set(ids).size !== ids.length)
      throw Error(path + ": use unique IDs");
  }
  unique(pkg.items, "items");
  unique(pkg.startingPack ?? [], "startingPack");
  if (pkg.startingPack?.some((i) => !pkg.items.includes(i)))
    throw Error("Invalid starting pack");
  unique(
    pkg.scenes.map((s) => s.id),
    "scenes",
  );
  const scenes = new Map(pkg.scenes.map((s) => [s.id, s]));
  function check(c: Condition, path: string): void {
    if ("all" in c)
      return c.all.forEach((part, i) => check(part, path + ".all." + i));
    if ("not" in c) return check(c.not, path + ".not");
    if (
      "fact" in c
        ? !Object.hasOwn(pkg.facts, c.fact)
        : !pkg.items.includes(c.hasItem)
    )
      throw Error(path + ": reference a declared fact or item");
  }
  if (!scenes.has(pkg.entry)) throw Error("entry: select an existing scene");
  const finish = new Set<string>();
  for (const s of pkg.scenes) {
    const path = "scenes." + s.id;
    if (s.sceneMap?.pieces.some((p) => !p.name.trim()))
      throw Error(path + ": give every map piece a name");
    unique(
      s.actions.map((a) => a.id),
      path + ".actions",
    );
    if (s.terminal) {
      if (s.actions.length || s.exits.length)
        throw Error(path + ": clear terminal actions and exits");
      finish.add(s.id);
    }
    for (const [index, point] of (s.dm.discoveries ?? []).entries()) {
      const key = path + ".dm.discoveries." + index;
      unique(point.actions, key + ".actions");
      for (const action of point.actions)
        if (!s.actions.some((a) => a.id === action))
          throw Error(key + ": reference a local action");
      for (const status of point.states) check(status.when, key);
    }
    for (const u of s.updates ?? []) check(u.requires, path);
    if (s.challenge) {
      const { won, lost, target, limit } = s.challenge;
      if (
        !pkg.heroes ||
        won === lost ||
        s.actions.filter((a) => a.check?.job).length < target + limit - 1
      )
        throw Error(path + ": insufficient distinct jobs");
      for (const fact of [won, lost]) check({ fact, equals: false }, path);
    }
    if (s.encounter) {
      const { victory, defeat, stop, lure, shortcut } = s.encounter;
      if (!pkg.heroes || victory === defeat)
        throw Error(path + ": invalid encounter");
      for (const fact of [victory, defeat])
        check({ fact, equals: false }, path);
      for (const item of [stop, lure, shortcut])
        if (item) check({ hasItem: item }, path);
    }
    for (const a of s.actions) {
      const key = path + ".actions." + a.id;
      check(a.requires, key + ".requires");
      if (
        (a.check && !pkg.heroes) ||
        (a.check?.job && !s.challenge) ||
        (a.progress && !s.challenge) ||
        (a.fight && !s.encounter) ||
        (!a.effects.length && !a.check?.job && !a.fight) ||
        (a.check && !a.check.job && !a.failure) ||
        (!a.check && a.failure)
      )
        throw Error(key + ": invalid resolution");
      if (a.check?.advantage)
        check({ fact: a.check.advantage, equals: true }, key);
      [...a.effects, ...(a.failure ?? [])].forEach((e, i) =>
        check(
          "item" in e ? { hasItem: e.item } : { fact: e.fact, equals: e.value },
          key + ".effects." + i,
        ),
      );
    }
    s.exits.forEach((e, i) => {
      if (!scenes.has(e.to))
        throw Error(path + ".exits." + i + ": select an existing destination");
      check(e.requires, path + ".exits." + i);
    });
  }
  const reached = new Set([pkg.entry]);
  for (const key of reached)
    for (const e of scenes.get(key)!.exits) reached.add(e.to);
  for (const key of finish)
    for (const s of pkg.scenes)
      if (s.exits.some((e) => e.to === key)) finish.add(s.id);
  for (const s of pkg.scenes)
    if (!reached.has(s.id) || !finish.has(s.id))
      throw Error(
        "scenes." + s.id + ": connect entry through this scene to a terminal",
      );
  return pkg;
}

export function allowed(
  c: Condition,
  state: { facts: Record<string, boolean>; pack: string[] },
): boolean {
  if ("all" in c) return c.all.every((p) => allowed(p, state));
  if ("not" in c) return !allowed(c.not, state);
  return "fact" in c
    ? state.facts[c.fact] === c.equals
    : state.pack.includes(c.hasItem);
}
