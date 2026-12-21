import { z } from "zod";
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
  z.strictObject({ type: z.literal("givePartyItem"), item: id }),
  z.strictObject({ type: z.literal("setFact"), fact: id, value: z.boolean() }),
]);
const action = z.strictObject({
  id,
  label: copy,
  requires,
  resolution: z.strictObject({ type: z.literal("partyConfirmation") }),
  effects: z.array(effect).min(1).max(32),
});
const scene = z.strictObject({
  id,
  read: copy,
  dm: z.strictObject({ secret: copy.optional() }),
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
    unique(
      s.actions.map((a) => a.id),
      path + ".actions",
    );
    if (s.terminal) {
      if (s.actions.length || s.exits.length)
        throw Error(path + ": clear terminal actions and exits");
      finish.add(s.id);
    }
    for (const a of s.actions) {
      const key = path + ".actions." + a.id;
      check(a.requires, key + ".requires");
      a.effects.forEach((e, i) =>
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
