import { heroes } from "../../campaigns/bellbringers.json";
import { narration, type Draft } from "../contracts/adventure";
import { parseCampaign } from "../engine/content";
export function compile(d: Draft, key: string, revision: number) {
  for (const region of d.regions ?? []) {
    if (!region.name.trim()) throw Error("Name each fog region");
    if (region.trigger === "enter" || region.trigger === "complete") {
      if (
        !region.scenes.length ||
        region.scenes.some((id) => !d.scenes.some((s) => s.id === id))
      )
        throw Error("Choose a scene for the fog region " + region.name);
    }
  }
  const facts: Record<string, boolean> = { always: true };
  const items: string[] = [];
  const names = new Map<string, string>();
  for (const t of d.things) {
    const name = t.name.trim().replace(/\s+/g, "_");
    if (
      !/^[a-z][a-z0-9_-]{0,63}$/i.test(name) ||
      names.has(t.id) ||
      name.startsWith("result_") ||
      [...names.values()].includes(name) ||
      Object.hasOwn(facts, name) ||
      name in Object.prototype
    )
      throw Error(
        "Use unique item and fact names beginning with a letter, up to 64 letters, spaces or digits.",
      );
    names.set(t.id, name);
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
    if (!s.ending && !s.exits.length)
      throw Error(s.id + " · Add a route or mark as ending");
    const actions = s.actions.map((a, j) => {
      const key = "result_" + i + "_" + j;
      if (
        !a.label.trim() ||
        (a.ability &&
          (!/^[a-z][a-z0-9_-]{0,63}$/i.test(a.skill) ||
            !Number.isInteger(a.dc) ||
            a.dc < 1 ||
            a.dc > 30))
      )
        throw Error(s.id + " · Check action name, skill and difficulty (1–30)");
      const rewards = [a.effect, a.ability ? a.loss : ""].filter(
        (k) => k && items.includes(requireThing(k)),
      );
      return {
        id: "action" + j,
        label: a.label,
        requires: rewards.length
          ? {
              all: [
                condition(a.when),
                ...rewards.map((k) => ({ not: condition(k) })),
              ],
            }
          : condition(a.when),
        resolution: { type: "partyConfirmation" },
        effects: [effect(a.effect, key)],
        successText: a.success.trim() || undefined,
        ...(a.ability
          ? {
              check: { ability: a.ability, skill: a.skill, dc: a.dc },
              failure: [effect(a.loss, key + "_failed")],
              failureText: a.failure.trim() || undefined,
            }
          : {}),
      };
    });
    return {
      id: s.id,
      sceneMap: s.sceneMap,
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
                actions: actions.map((a) => a.id),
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
  return parseCampaign({
    schemaVersion: 1,
    id: "gm" + key,
    version: "v" + revision,
    title: d.title,
    entry: d.entry,
    heroes,
    items,
    facts,
    scenes,
  });
}
