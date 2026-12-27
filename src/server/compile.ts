import type { ItemDescription } from "../contracts/game";
import type { Interaction } from "../contracts/action";
import { heroes } from "../../campaigns/bellbringers.json";
import {
  narration,
  thingKey,
  thingNameError,
  type Draft,
} from "../contracts/adventure";
import { parseCampaign, parseRehearsal } from "../engine/content";
export function collectionProblem(action: Interaction, item: string) {
  if (action.effect === item || (action.ability && action.loss === item))
    return "Collection already awards the linked item";
  if (
    action.when === item ||
    action.onSuccess?.spend === item ||
    (action.ability && action.onFailure?.spend === item)
  )
    return "Collection cannot require the item being collected";
}

export function actionSkill(a: Interaction) {
  const skill =
    a.skill.trim().toLowerCase() === "sleight of hand"
      ? "Sleight"
      : a.skill.trim().replace(/\s+/g, "");
  if (
    /^[a-z][a-z0-9_-]{0,63}$/i.test(skill) &&
    Number.isInteger(a.dc) &&
    a.dc >= 1 &&
    a.dc <= 30
  )
    return skill;
}

export function compile(
  d: Draft,
  key: string,
  revision: number,
  mode: "publish" | "rehearsal" = "publish",
) {
  const rehearsal = mode === "rehearsal";
  if (rehearsal) {
    // Validate fog triggers only for publishing. Rehearsals use the saved layout separately.
    d = {
      ...d,
      title: d.title.trim() || "Untitled adventure",
      regions: undefined,
      scenes: d.scenes.map((scene, index) => ({
        ...scene,
        name: scene.name.trim() || "Scene " + (index + 1),
        read: scene.read.trim() || "[Narration pending]",
        exits: scene.exits
          .filter((exit) => exit.to)
          .map((exit) => ({
            ...exit,
            label: exit.label.trim() || "Untitled route",
          })),
      })),
    };
  }
  for (const region of d.regions ?? []) {
    if (!region.name.trim()) throw Error("Name each fog region");
    if (region.trigger === "enter" || region.trigger === "complete") {
      if (
        !region.scenes.length ||
        region.scenes.some((id) => !d.scenes.some((s) => s.id === id))
      )
        throw Error(
          "Choose a scene for the fog region " +
            region.name +
            " in Story Map → Fog of War, or set it to GM only.",
        );
    }
  }
  const facts: Record<string, boolean> = { always: true };
  const items: string[] = [];
  const itemDescriptions: Record<string, ItemDescription> = {};
  const itemImages: Record<string, string> = {};
  const names = new Map<string, string>();
  for (const t of d.things) {
    const name = thingKey(t.name);
    const error = thingNameError(name, names.values());
    if (error) throw Error("Item or fact: " + error);
    if (names.has(t.id)) throw Error("Use unique item and fact IDs.");
    names.set(t.id, name);
    if (t.item && (t.description?.trim() || t.gmDescription?.trim()))
      itemDescriptions[name] = {
        description: t.description?.trim() || undefined,
        gmDescription: t.gmDescription?.trim() || undefined,
      };
    if (t.item && t.image) itemImages[name] = t.image;
    if (t.item) items.push(name);
    else facts[name] = false;
  }
  function requireThing(k: string) {
    const name = names.get(k);
    if (!name) throw Error("Replace a missing item or fact");
    return name;
  }
  function condition(k: string) {
    const name = k ? requireThing(k) : "always";
    return items.includes(name)
      ? { hasItem: name }
      : { fact: name, equals: true };
  }
  function effect(k: string, fallback: string) {
    const name = k ? requireThing(k) : fallback;
    if (!k) facts[name] = false;
    return items.includes(name)
      ? { type: "givePartyItem", item: name }
      : { type: "setFact", fact: name, value: true };
  }
  const scenes = d.scenes.map((s, i) => {
    if (!s.name.trim() || !s.read.trim())
      throw Error(s.id + " · Add a scene name and narration");
    if (!rehearsal && !s.ending && !s.exits.length)
      throw Error(s.id + " · Add a route or mark as ending");
    const entries: {
      action: Interaction;
      piece?: string;
      kind?: "inspect" | "collect";
    }[] = s.actions.map((action) => ({ action }));
    for (const piece of s.sceneMap?.pieces ?? []) {
      for (const kind of ["inspect", "collect"] as const) {
        const action = piece[kind];
        if (!action || (kind === "collect" && piece.link?.mode !== "collect"))
          continue;
        if (s.ending)
          throw Error(s.id + " · Remove map actions from the ending");
        if (kind === "collect" && piece.link) {
          const problem = collectionProblem(action, piece.link.item);
          if (problem) throw Error(s.id + " · " + problem);
        }
        entries.push({ action, piece: piece.id, kind });
      }
    }
    let encounter;
    function consequences(extra: Interaction["onSuccess"]) {
      const effects = [];
      if (extra?.spend) {
        const item = requireThing(extra.spend);
        if (!items.includes(item))
          throw Error(s.id + " · Choose an item to remove");
        effects.push({ type: "spendItem", item });
      }
      if (extra?.damage)
        effects.push({ type: "damageLead", amount: extra.damage });
      if (extra?.reveal)
        effects.push({ type: "revealPiece", piece: extra.reveal });
      if (extra?.encounter) effects.push({ type: "encounter" });
      return effects;
    }
    const actions = entries.map(({ action: a, piece, kind }, j) => {
      const key = "result_" + i + "_" + j;
      const skill = actionSkill(a);
      if ((!rehearsal && !a.label.trim()) || (a.ability && !skill))
        throw Error(s.id + " · Check action name, skill and difficulty (1–30)");
      const rewards = [a.effect, a.ability ? a.loss : ""].filter(
        (k) => k && items.includes(requireThing(k)),
      );
      const spends = [
        a.onSuccess?.spend,
        a.ability && a.onFailure?.spend,
      ].filter((k): k is string => !!k);
      if (spends.some((k) => rewards.includes(k)))
        throw Error(
          s.id + " · Cannot both give and require removal of the same item",
        );
      return {
        id: "action" + j,
        binding:
          piece && kind
            ? {
                piece,
                kind,
                retry: !!a.retry,
                inspection: kind === "collect" ? a.inspection : undefined,
                collectOnFailure: !!a.collectOnFailure,
              }
            : undefined,
        failureImage: a.ability ? a.failureImage : undefined,
        label: a.label.trim() || "Untitled action " + (j + 1),
        glyph: a.glyph,
        beforeImage: a.beforeImage,
        successImage: a.successImage,
        requires:
          rewards.length || spends.length
            ? {
                all: [
                  condition(a.when),
                  ...spends.map(condition),
                  ...rewards.map((k) => ({ not: condition(k) })),
                ],
              }
            : condition(a.when),
        resolution: { type: "partyConfirmation" },
        effects: [effect(a.effect, key), ...consequences(a.onSuccess)],
        successText: a.success.trim() || undefined,
        ...(a.ability
          ? {
              check: { ability: a.ability, skill, dc: a.dc },
              failure: [
                effect(a.loss, key + "_failed"),
                ...consequences(a.onFailure),
              ],
              failureText: a.failure.trim() || undefined,
            }
          : {}),
      };
    });
    if (
      actions.some((a) =>
        [...a.effects, ...(a.failure ?? [])].some(
          (e) => e.type === "encounter",
        ),
      )
    ) {
      const victory = "result_" + i + "_victory",
        defeat = "result_" + i + "_defeat";
      facts[victory] = facts[defeat] = false;
      const name = s.foe?.trim() || "Guard";
      encounter = {
        skirmish: true,
        zones: ["Near", "Middle", "Far"],
        objective: "Defeat the attackers.",
        victory,
        defeat,
        enemies: Array.from({ length: 6 }, () => ({
          name,
          hp: 6,
          ac: 11,
          zone: 0,
          ranged: false,
          bonus: 3,
          damage: 4,
          extra: 0,
          dex: 1,
          wis: 0,
        })),
      };
    }
    return {
      encounter,
      id: s.id,
      sceneMap: s.sceneMap && {
        ...s.sceneMap,
        pieces: s.sceneMap.pieces.map((source) => {
          const piece = { ...source };
          delete piece.inspect;
          delete piece.collect;
          if (!piece.link) return piece;
          const item = names.get(piece.link.item);
          if (!item || !items.includes(item))
            throw Error(s.id + " · Choose an item for " + piece.name);
          return { ...piece, link: { ...piece.link, item } };
        }),
      },
      image: s.image,
      read: narration(d, s),
      goal: s.goal.trim() || undefined,
      location: {
        name: s.name,
        x: 10 + (i % 4) * 26,
        y:
          (10 +
            (Math.floor(i / 4) * 80) /
              Math.max(1, Math.ceil(d.scenes.length / 4) - 1)) |
          0,
      },
      dm: {
        secret:
          [d.background, s.secret].filter(Boolean).join("\n\n") || undefined,
        discoveries: s.clue.trim()
          ? [
              {
                title: s.name,
                cue: s.clue,
                truth: s.secret.trim() || s.clue,
                trigger: "When the party investigates",
                actions: actions.filter((a) => !a.binding).map((a) => a.id),
                states: [],
              },
            ]
          : [],
      },
      terminal: s.ending,
      actions,
      exits: s.exits.map(({ label, to, when }) => ({
        label,
        to,
        requires: condition(when),
      })),
    };
  });
  const parse = rehearsal ? parseRehearsal : parseCampaign;
  return parse({
    schemaVersion: 1,
    id: "gm" + key,
    version: "v" + revision,
    title: d.title,
    entry: d.entry,
    heroes,
    items,
    itemDescriptions: Object.keys(itemDescriptions).length
      ? itemDescriptions
      : undefined,
    itemImages: Object.keys(itemImages).length ? itemImages : undefined,
    facts,
    scenes,
  });
}
