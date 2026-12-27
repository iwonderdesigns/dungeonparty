import { sceneMap } from "../contracts/maps";
import { z } from "zod";
import { archetype, challenge, check, encounter } from "./party";
import { actionGlyph, id, itemDescription } from "../contracts/game";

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
// The Workshop joins two independently authored 1,800-character fields with a blank line.
const combinedCopy = z.string().trim().min(1).max(3602);
const effect = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("damageLead"),
    amount: z.int().min(1).max(100),
  }),
  z.strictObject({ type: z.literal("revealPiece"), piece: id }),
  z.strictObject({ type: z.literal("encounter") }),
  z.strictObject({ type: z.literal("spendItem"), item: id }),
  z.strictObject({ type: z.literal("givePartyItem"), item: id }),
  z.strictObject({ type: z.literal("setFact"), fact: id, value: z.boolean() }),
]);
const action = z.strictObject({
  binding: z
    .strictObject({
      piece: id,
      kind: z.enum(["inspect", "collect"]),
      retry: z.boolean(),
      inspection: z.enum(["required", "advantage"]).optional(),
      collectOnFailure: z.boolean(),
    })
    .optional(),
  failureImage: z.uuid().optional(),
  glyph: actionGlyph.optional(),
  beforeImage: z.uuid().optional(),
  successImage: z.uuid().optional(),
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
  image: z.uuid().optional(),
  sceneMap: sceneMap.optional(),
  id,
  read: combinedCopy,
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
    secret: combinedCopy.optional(),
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
  actions: z.array(action).max(350),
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
  itemDescriptions: z.record(id, itemDescription).optional(),
  itemImages: z.record(id, z.uuid()).optional(),
  facts: z.record(id, z.boolean()),
  scenes: z.array(scene).min(1).max(100),
});
export type Campaign = z.infer<typeof schema>;

export function parseCampaign(raw: unknown): Campaign {
  return validateCampaign(raw, true);
}

export function parseRehearsal(raw: unknown): Campaign {
  return validateCampaign(raw, false);
}

function validateCampaign(
  raw: unknown,
  requireCompleteRoutes: boolean,
): Campaign {
  if (new TextEncoder().encode(JSON.stringify(raw)).length > 1048576)
    throw Error("Reduce package to 1 MiB");
  const pkg = schema.parse(raw);
  function unique(ids: string[], path: string) {
    if (new Set(ids).size !== ids.length)
      throw Error(path + ": use unique IDs");
  }
  unique(pkg.items, "items");
  if (
    Object.keys(pkg.itemDescriptions ?? {}).some(
      (item) => !pkg.items.includes(item),
    )
  )
    throw Error("Descriptions must reference declared items");
  if (
    Object.keys(pkg.itemImages ?? {}).some((item) => !pkg.items.includes(item))
  )
    throw Error("Item images must reference declared items");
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
  for (const s of pkg.scenes) {
    const path = "scenes." + s.id;
    if (s.sceneMap?.pieces.some((p) => !p.name.trim()))
      throw Error(path + ": give every map piece a name");
    for (const piece of s.sceneMap?.pieces ?? []) {
      if (piece.inspect || piece.collect)
        throw Error(path + ": compile map interactions before publishing");
      const link = piece.link;
      if (!link) continue;
      if (s.terminal && link.mode !== "inspect")
        throw Error(
          path +
            ": disable collection and scene action links for " +
            piece.name +
            " in an ending",
        );
      if (!pkg.items.includes(link.item))
        throw Error(path + ": link " + piece.name + " to a declared item");
      if (
        link.mode === "action" &&
        !s.actions.some(
          (a) =>
            !a.binding &&
            a.effects.some(
              (e) => e.type === "givePartyItem" && e.item === link.item,
            ),
        )
      )
        throw Error(
          path +
            ": add a scene action that awards " +
            link.item +
            " for " +
            piece.name,
        );
    }
    unique(
      s.actions.map((a) => a.id),
      path + ".actions",
    );
    if (s.terminal) {
      if (s.actions.length || s.exits.length)
        throw Error(path + ": clear terminal actions and exits");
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
    if (s.actions.filter((a) => !a.binding).length > 50)
      throw Error(path + ": use at most 50 scene actions");
    const bound = new Set<string>();
    for (const a of s.actions) {
      const key = path + ".actions." + a.id;
      if (a.binding) {
        const { kind, piece, inspection } = a.binding;
        const target = s.sceneMap?.pieces.find((p) => p.id === piece);
        const slot = kind + ":" + piece;
        if (
          !target ||
          bound.has(slot) ||
          !pkg.heroes ||
          (kind === "collect" && target.link?.mode !== "collect")
        )
          throw Error(key + ": invalid map interaction");
        if (
          inspection &&
          (kind !== "collect" ||
            !s.actions.some(
              (other) =>
                other.binding?.kind === "inspect" &&
                other.binding.piece === piece,
            ))
        )
          throw Error(
            path + ": add an inspection to " + target.name + " first",
          );
        bound.add(slot);
      }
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
      [...a.effects, ...(a.failure ?? [])].forEach((e, i) => {
        if (e.type === "revealPiece") {
          if (!s.sceneMap?.pieces.some((p) => p.id === e.piece))
            throw Error(path + ": choose an existing map object to reveal");
          return;
        }
        if (e.type === "damageLead" || e.type === "encounter") {
          if (!pkg.heroes || (e.type === "encounter" && !s.encounter))
            throw Error(key + ": invalid party effect");
          return;
        }
        check(
          "item" in e ? { hasItem: e.item } : { fact: e.fact, equals: e.value },
          key + ".effects." + i,
        );
      });
    }
    s.exits.forEach((e, i) => {
      if (!scenes.has(e.to))
        throw Error(path + ".exits." + i + ": select an existing destination");
      check(e.requires, path + ".exits." + i);
    });
  }
  // An in-progress rehearsal may have dead ends. Still validate every reference above.
  if (!requireCompleteRoutes) return pkg;
  const { reached, finish } = routeCoverage(pkg.entry, pkg.scenes);
  for (const s of pkg.scenes)
    if (!reached.has(s.id) || !finish.has(s.id))
      throw Error(
        "scenes." + s.id + ": connect entry through this scene to a terminal",
      );
  return pkg;
}

export function routeCoverage(
  entry: string,
  list: { id: string; terminal?: boolean; exits: { to: string }[] }[],
) {
  const scenes = new Map(list.map((s) => [s.id, s]));
  const finish = new Set(list.filter((s) => s.terminal).map((s) => s.id));
  const reached = new Set([entry]);
  for (const key of reached)
    for (const e of scenes.get(key)?.exits ?? []) reached.add(e.to);
  for (const key of finish)
    for (const s of list)
      if (s.exits.some((e) => e.to === key)) finish.add(s.id);
  return { reached, finish };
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
