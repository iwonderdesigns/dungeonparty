import { z } from "zod";
import { ability, id, profile } from "../contracts/game";

const label = z.string().trim().min(1).max(100);
const score = z.int().min(-5).max(10);
const die = z.int().min(2).max(20);
const vitality = z.int().min(1).max(100);
const zone = z.int().min(0).max(2);
export const archetype = z.strictObject({
  name: label,
  hp: vitality,
  ac: vitality,
  stats: z.strictObject({
    str: score,
    dex: score,
    con: score,
    int: score,
    wis: score,
    cha: score,
  }),
  trained: z.array(id).max(20),
  attack: label,
  save: z.enum(["wis", "dex"]).optional(),
  weaken: z.boolean().optional(),
  damage: die,
  bonus: score,
  ranged: z.boolean(),
});
export const challenge = z.strictObject({
  target: z.int().min(1).max(20),
  limit: z.int().min(1).max(20),
  won: id,
  lost: id,
});
export const encounter = z.strictObject({
  skirmish: z.boolean().optional(),
  zones: z.tuple([label, label, label]),
  objective: label,
  victory: id,
  defeat: id,
  enemies: z
    .array(
      z.strictObject({
        name: label,
        hp: vitality,
        ac: vitality,
        zone,
        ranged: z.boolean(),
        bonus: score,
        damage: die,
        extra: score,
        dex: score,
        wis: score,
      }),
    )
    .length(6),
  shortcut: id.optional(),
  stop: id.optional(),
  lure: id.optional(),
});
export const check = z.strictObject({
  ability,
  skill: id,
  dc: z.int().min(1).max(30),
  advantage: id.optional(),
  consumeWithHelp: z.boolean().optional(),
  job: z.boolean().optional(),
});
const draft = z.strictObject({
  kind: z.int().nonnegative(),
  stats: archetype.shape.stats,
  profile,
});
export const hero = z.strictObject({
  stats: archetype.shape.stats.optional(),
  profile: profile.optional(),
  kind: z.int().min(0),
  hp: z.int().nonnegative(),
  potion: z.boolean(),
  zone,
  guard: z.boolean(),
});
export const partyState = z.strictObject({
  drafts: z.array(draft.nullable()).max(6).optional(),
  lead: z.int(),
  helper: z.int().nullable(),
  heroes: z.array(hero.nullable()).max(6),
  log: z.string(),
  progress: z.int().nonnegative(),
  setbacks: z.int().nonnegative(),
  used: z.array(id),
  combat: z
    .strictObject({
      hp: z.array(z.int()),
      zones: z.array(zone),
      order: z.array(z.int()),
      turn: z.int(),
      round: z.int(),
      moved: z.boolean(),
      brake: z.boolean(),
      locked: z.boolean(),
      weakened: z.array(z.boolean()),
      called: z.boolean(),
    })
    .optional(),
});
export type Party = z.infer<typeof partyState>;
export type Die = (sides: number) => number;
export type Hero = z.infer<typeof hero>;
export type Card = z.infer<typeof archetype>;
// Keep the class specialty and total, then shuffle the other modifiers.
export function rerollStats(base: Card["stats"], roll: Die) {
  const stats = { ...base };
  const keys = ability.options.filter(
    (key) => base[key] !== Math.max(...Object.values(base)),
  );
  for (let i = keys.length - 1; i > 0; i--) {
    const a = keys[i],
      b = keys[roll(i + 1) - 1];
    [stats[a], stats[b]] = [stats[b], stats[a]];
  }
  if (keys.length && keys.every((k) => stats[k] === base[k])) {
    const a = keys[0],
      b = keys.find((k) => stats[k] !== stats[a]);
    if (b) [stats[a], stats[b]] = [stats[b], stats[a]];
  }
  return stats;
}
type Battle = z.infer<typeof encounter>;
export function rollCheck(
  rule: z.infer<typeof check>,
  card: Card,
  help: boolean,
  roll: Die,
) {
  const first = roll(20),
    second = help ? roll(20) : 0;
  const modifier =
    card.stats[rule.ability] + (card.trained.includes(rule.skill) ? 2 : 0);
  const total = Math.max(first, second) + modifier;
  return {
    total,
    passed: total >= rule.dc,
    log: `${card.name} · ${rule.skill} · d20 ${first}${second ? " or " + second : ""} · ${total} vs DC ${rule.dc} · ${total >= rule.dc ? "Success" : "Setback"}`,
  };
}

export function startBattle(p: Party, b: Battle, cards: Card[], roll: Die) {
  const heroes = p.heroes as Hero[];
  const foes = b.enemies.slice(0, heroes.length);
  const initiative = [
    ...heroes.map((h) => roll(20) + (h.stats ?? cards[h.kind].stats).dex),
    ...foes.map(() => roll(20)),
  ];
  p.combat = {
    hp: foes.map((f) => f.hp),
    zones: foes.map((f) => f.zone),
    order: initiative
      .map((_, i) => i)
      .sort((a, b) => initiative[b] - initiative[a]),
    turn: 0,
    round: 1,
    moved: false,
    brake: false,
    locked: !!b.skirmish,
    weakened: foes.map(() => false),
    called: false,
  };
  p.log = "Initiative rolled. " + b.objective;
}

export type Option = { id: string; label: string };
export function options(
  p: Party,
  b: Battle,
  cards: Card[],
  pack: string[],
  seat: number | undefined,
  dm: boolean,
) {
  const c = p.combat!;
  const heroes = p.heroes as Hero[];
  const actor = c.order[c.turn],
    h = heroes[actor];
  const result: Option[] = [];
  const add = (id: string, label: string) => result.push({ id, label });
  if (!h) {
    if (dm) {
      const i = actor - heroes.length;
      const foe = b.enemies[i];
      const nearest = nearestHero(heroes, c.zones[i]);
      const target = heroes.indexOf(nearest) + 1;
      const intent =
        !foe.ranged && Math.abs(nearest.zone - c.zones[i]) > 1
          ? "move toward"
          : "attack";
      add(
        "enemy",
        foe.name + " · " + intent + " hero " + target + " (nearest)",
      );
    }
    return result;
  }
  if (dm || (seat !== undefined && actor !== seat)) return result;
  if (!c.moved) {
    b.zones.forEach((name, i) => {
      if (Math.abs(i - h.zone) === 1) add("move" + i, "Move to " + name);
    });
    if (b.shortcut && pack.includes(b.shortcut) && h.zone === 0)
      add("shortcut", "Use " + b.shortcut + " to reach the objective");
  }
  if (!b.skirmish && h.zone === 1) add("objective", b.objective);
  if (h.zone === 0 && !c.locked) add("brake", "Hold lever · stop next pulse");
  if (!c.locked && b.stop && pack.includes(b.stop))
    add("stop", "Use " + b.stop + " · stop all pulses");
  if (!c.called && b.lure && pack.includes(b.lure))
    add("lure", "Use " + b.lure + " · draw melee guards here");
  const card = cards[h.kind];
  c.hp.forEach((hp, i) => {
    if (hp > 0 && (card.ranged || c.zones[i] === h.zone))
      add(
        "attack" + i,
        card.attack + " · " + b.enemies[i].name + " " + (i + 1),
      );
  });
  heroes.forEach((other, i) => {
    if (other.zone !== h.zone) return;
    if (!other.hp) add("revive" + i, "Revive hero " + (i + 1));
    if (h.potion && other.hp < cards[other.kind].hp)
      add("heal" + i, "Use potion on hero " + (i + 1) + " · +5 HP");
  });
  add("guard", "Defend");
  return result;
}
function hit(
  roll: Die,
  bonus: number,
  ac: number,
  sides: number,
  extra: number,
  guard = false,
) {
  const first = roll(20),
    d = guard ? Math.min(first, roll(20)) : first;
  const damage =
    d === 1 || (d !== 20 && d + bonus < ac)
      ? 0
      : Math.max(0, roll(sides) + extra + (d === 20 ? roll(sides) : 0));
  return { damage, text: `d20 ${d} · ${damage ? damage + " damage" : "miss"}` };
}
function nearestHero(heroes: Hero[], zone: number) {
  return heroes
    .filter((h) => h.hp > 0)
    .sort((a, b) => Math.abs(a.zone - zone) - Math.abs(b.zone - zone))[0];
}
// The caller has already matched the option against the acting seat's projection.
export function battleTurn(
  p: Party,
  b: Battle,
  cards: Card[],
  choice: string,
  roll: Die,
  facts: Record<string, boolean>,
) {
  const c = p.combat!,
    heroes = p.heroes as Hero[],
    actor = c.order[c.turn],
    h = heroes[actor];
  const target = Number(choice.slice(-1));
  let outcome:
    | { passed: boolean; save?: { total: number; dc: number; roller: string } }
    | undefined;
  if (choice === "enemy") {
    const i = actor - heroes.length,
      foe = b.enemies[i];
    const distance = (hero: Hero) => Math.abs(hero.zone - c.zones[i]);
    const t = nearestHero(heroes, c.zones[i]);
    if (!foe.ranged && distance(t))
      c.zones[i] += Math.sign(t.zone - c.zones[i]);
    if (foe.ranged || !distance(t)) {
      const strike = hit(
        roll,
        foe.bonus,
        cards[t.kind].ac,
        foe.damage,
        foe.extra,
        t.guard || c.weakened[i],
      );
      outcome = { passed: strike.damage > 0 };
      c.weakened[i] = false;
      t.hp = Math.max(0, t.hp - strike.damage);
      p.log =
        foe.name + " → hero " + (heroes.indexOf(t) + 1) + " · " + strike.text;
    } else p.log = foe.name + " moves to " + b.zones[c.zones[i]];
  } else if (choice.startsWith("move") || choice === "shortcut") {
    h.zone = choice === "shortcut" ? 1 : target;
    c.moved = true;
    p.log = "Moved to " + b.zones[h.zone];
    return;
  } else if (choice.startsWith("attack")) {
    const card = cards[h.kind],
      foe = b.enemies[target];
    function save(stat: "wis" | "dex") {
      const total = roll(20) + foe[stat];
      const dc = 13;
      outcome = { passed: total >= dc, save: { total, dc, roller: foe.name } };
      const damage = total >= dc ? 0 : roll(card.damage) + card.bonus;
      return {
        damage,
        text: `${stat.toUpperCase()} save ${total} vs ${dc} · ${damage} damage`,
      };
    }
    const strike = card.save
      ? save(card.save)
      : hit(roll, 5, foe.ac, card.damage, card.bonus);
    outcome ??= { passed: strike.damage > 0 };
    if (card.weaken && strike.damage) c.weakened[target] = true;
    c.hp[target] = Math.max(0, c.hp[target] - strike.damage);
    p.log = card.attack + " → " + foe.name + " · " + strike.text;
  } else if (choice.startsWith("heal") || choice.startsWith("revive")) {
    const t = heroes[target];
    if (choice.startsWith("heal")) {
      h.potion = false;
      t.hp = Math.min(cards[t.kind].hp, t.hp + 5);
    } else t.hp = 1;
    p.log = "Hero " + (target + 1) + " now has " + t.hp + " HP.";
  } else {
    if (choice === "guard") h.guard = true;
    if (choice === "brake") c.brake = true;
    if (choice === "stop") c.locked = true;
    if (choice === "lure") {
      c.called = true;
      c.zones = c.zones.map((z, i) => (b.enemies[i].ranged ? z : h.zone));
    }
    p.log = cards[h.kind].name + " · " + choice;
  }
  const wipe = heroes.every((hero) => !hero.hp);
  if (wipe || choice === "objective" || c.hp.every((hp) => !hp)) {
    facts[wipe ? b.defeat : b.victory] = true;
    heroes.forEach((hero) => {
      hero.hp = Math.max(hero.hp, 1);
      hero.guard = false;
      hero.zone = 0;
    });
    delete p.combat;
    p.log += wipe ? " · Party rescued at 1 HP." : " · Encounter complete.";
    return outcome;
  }
  c.moved = false;
  do {
    c.turn = (c.turn + 1) % c.order.length;
    if (!c.turn) {
      c.round++;
      if (!c.brake && !c.locked) {
        heroes.forEach((hero) => {
          if (hero.zone === 1) hero.zone = 2;
        });
        c.zones = c.zones.map((z) => (z === 1 ? 2 : z));
        p.log +=
          " · Pulse pushed everyone in " +
          b.zones[1] +
          " to " +
          b.zones[2] +
          ".";
      }
      c.brake = false;
    }
    const next = c.order[c.turn];
    if (heroes[next]?.hp) {
      heroes[next].guard = false;
      break;
    }
    if (c.hp[next - heroes.length] > 0) break;
  } while (true);
  return outcome;
}
