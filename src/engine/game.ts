import { allowed, type Campaign } from "./content";
import type { Command, Role, View } from "../contracts/game";
import {
  rollCheck,
  options,
  battleTurn,
  startBattle,
  type Die,
  type Party,
} from "./party";
type Context = { seat?: number; size?: number; roll?: Die };
function ready(p: Party, size = 3) {
  return p.heroes.length >= size && p.heroes.every(Boolean);
}

export function initial(pkg: Campaign, visit = 1) {
  return {
    scene: pkg.entry,
    visit,
    pack: [...(pkg.startingPack ?? [])],
    party: pkg.heroes
      ? ({
          lead: 0,
          helper: null,
          heroes: [],
          progress: 0,
          setbacks: 0,
          used: [],
          log: "",
        } as Party)
      : undefined,
    facts: { ...pkg.facts },
    pending: null as null | { action: string; proposalId: string },
  };
}
type State = ReturnType<typeof initial>;
function current(pkg: Campaign, state: State) {
  return pkg.scenes.find((s) => s.id === state.scene)!;
}

export function resolve(
  pkg: Campaign,
  state: State,
  role: Role,
  c: Command,
  context: Context = {},
): State | null {
  if (state.visit !== c.sceneVisit) return null;
  const scene = current(pkg, state);
  if (role === "dm" && c.type === "reset") return initial(pkg, state.visit + 1);
  const party = state.party ? structuredClone(state.party) : undefined;
  const { seat, size, roll } = context;
  if (c.type === "recruit") {
    if (
      !party ||
      role !== "guest" ||
      state.scene !== pkg.entry ||
      state.pending ||
      !pkg.heroes?.[c.kind]
    )
      return null;
    const index = seat ?? party.heroes.length;
    if (index < 0 || index >= 6 || party.heroes[index]) return null;
    while (party.heroes.length <= index) party.heroes.push(null);
    party.heroes[index] = {
      kind: c.kind,
      hp: pkg.heroes[c.kind].hp,
      potion: true,
      zone: 0,
      guard: false,
    };
    return { ...state, party };
  }
  if (scene.terminal) return null;
  if (party && !ready(party, size)) return null;
  if (c.type === "battle") {
    if (!party?.combat || !scene.encounter || !pkg.heroes || !roll) return null;
    if (
      !options(
        party,
        scene.encounter,
        pkg.heroes,
        state.pack,
        seat,
        role === "dm",
      ).some((o) => o.id === c.choice)
    )
      return null;
    const facts = { ...state.facts };
    battleTurn(party, scene.encounter, pkg.heroes, c.choice, roll, facts);
    return { ...state, party, facts };
  }
  if (party?.combat) return null;
  if (c.type === "lead" || c.type === "help") {
    if (
      role !== "guest" ||
      !party ||
      state.pending ||
      !party.heroes[c.index] ||
      (seat !== undefined && seat !== c.index)
    )
      return null;
    if (c.type === "lead") {
      party.lead = c.index;
      party.helper = null;
    } else {
      if (c.index === party.lead) return null;
      party.helper = c.index;
    }
    return { ...state, party };
  }
  if (c.type === "propose") {
    if (
      party &&
      ((seat !== undefined && party.lead !== seat) ||
        party.used.includes(c.action))
    )
      return null;
    const action = scene.actions.find((a) => a.id === c.action);
    if (
      role !== "guest" ||
      state.pending ||
      !action ||
      !allowed(action.requires, state)
    )
      return null;
    return { ...state, pending: { action: c.action, proposalId: c.commandId } };
  }
  if (role !== "dm") return null;
  if (c.type === "reset") return null;
  if (c.type === "advance") {
    const exit = scene.exits[c.exit];
    if (!exit || !allowed(exit.requires, state)) return null;
    if (party)
      Object.assign(party, {
        used: [],
        progress: 0,
        setbacks: 0,
        helper: null,
        log: "",
      });
    return {
      ...state,
      party,
      scene: exit.to,
      visit: state.visit + 1,
      pending: null,
    };
  }
  if (state.pending?.proposalId !== c.proposalId) return null;
  const action = scene.actions.find((a) => a.id === state.pending?.action);
  if (!action || !allowed(action.requires, state)) return null;
  const next = {
    ...state,
    pending: null,
    pack: [...state.pack],
    facts: { ...state.facts },
  };
  let passed = true;
  if (party && pkg.heroes) {
    next.party = party;
    if (action.check) {
      if (!roll) return null;
      const card = pkg.heroes[party.heroes[party.lead]!.kind];
      const bonus = action.check.advantage;
      const outcome = rollCheck(
        action.check,
        card,
        party.helper !== null || !!(bonus && state.facts[bonus]),
        roll,
      );
      if (bonus && (party.helper === null || action.check.consumeWithHelp))
        next.facts[bonus] = false;
      party.helper = null;
      passed = outcome.passed;
      party.log = outcome.log;
      party.used.push(action.id);
    } else party.log = action.label;
    const text = passed ? action.successText : action.failureText;
    if (text) party.log += " · " + text;
    if (action.fight) {
      if (!scene.encounter || !roll) return null;
      startBattle(party, scene.encounter, pkg.heroes, roll);
    }
    if (scene.challenge && (action.progress || action.check?.job)) {
      const { target, limit, won, lost } = scene.challenge;
      if (party.progress >= target || party.setbacks >= limit) return null;
      if (passed) party.progress++;
      else party.setbacks++;
      if (party.progress >= target) next.facts[won] = true;
      if (party.setbacks >= limit) next.facts[lost] = true;
    }
  }
  for (const e of passed ? action.effects : (action.failure ?? [])) {
    switch (e.type) {
      case "spendItem":
        if (!next.pack.includes(e.item)) return null;
        next.pack = next.pack.filter((i) => i !== e.item);
        break;
      case "givePartyItem":
        if (next.pack.includes(e.item)) return null;
        next.pack.push(e.item);
        break;
      case "setFact":
        next.facts[e.fact] = e.value;
        break;
      default:
        return null;
    }
  }
  return next;
}

export function project(
  pkg: Campaign,
  state: State,
  role: Role,
  seq: number,
  context: Context = {},
): View {
  const scene = current(pkg, state);
  const view: View = {
    role,
    title: pkg.title,
    sceneVisit: state.visit,
    observedSeq: String(seq),
    read: scene.read,
    terminal: !!scene.terminal,
    pack: [...state.pack],
    actions:
      state.pending || role === "dm"
        ? []
        : scene.actions
            .filter((a) => allowed(a.requires, state))
            .map(({ id, label }) => ({ id, label })),
    exits: scene.exits.flatMap((e, index) =>
      allowed(e.requires, state) ? [{ index, label: e.label }] : [],
    ),
  };
  if (scene.updates)
    view.updates = scene.updates
      .filter((u) => allowed(u.requires, state))
      .map((u) => u.text);
  const p = state.party;
  if (p && pkg.heroes) {
    const cards = pkg.heroes,
      b = scene.encounter,
      c = p.combat;
    const { seat, size } = context;
    const full = ready(p, size);
    const info: NonNullable<View["party"]> = {
      lead: p.lead,
      seat,
      ready: full,
      log: p.log,
      canAdd:
        role === "guest" &&
        state.scene === pkg.entry &&
        !state.pending &&
        (seat === undefined ? p.heroes.length < 6 : !p.heroes[seat]),
      choices: cards.map(({ name, hp, ac, attack }) => ({
        name,
        hp,
        ac,
        attack,
      })),
      heroes: p.heroes.map((h, i) =>
        h
          ? `${i + 1}. ${cards[h.kind].name} · ${h.hp}/${cards[h.kind].hp} HP${h.potion ? " · Potion" : ""}${p.helper === i ? " · Helping" : ""}${c && b ? " · " + b.zones[h.zone] : ""}`
          : "Waiting for hero",
      ),
    };
    view.party = info;
    if (!full || c) {
      view.actions = [];
      view.exits = [];
    }
    if (seat !== undefined && seat !== p.lead) view.actions = [];
    view.actions = view.actions.filter((a) => !p.used.includes(a.id));
    if (scene.challenge)
      info.challenge = `Progress ${p.progress}/${scene.challenge.target} · Setbacks ${p.setbacks}/${scene.challenge.limit}`;
    if (c && b) {
      const turn = c.order[c.turn];
      info.combat = {
        round: c.round,
        turn:
          turn < p.heroes.length
            ? "Hero " + (turn + 1)
            : b.enemies[turn - p.heroes.length].name + " (DM)",
        pulse: c.locked
          ? "Pulses disabled"
          : c.brake
            ? "Next pulse blocked"
            : "Round end · " + b.zones[1] + " → " + b.zones[2],
        zones: b.zones.map(
          (zone, i) =>
            zone +
            " · " +
            (c.hp
              .flatMap((hp, j) =>
                hp && c.zones[j] === i
                  ? [b.enemies[j].name + " " + (j + 1) + " (" + hp + " HP)"]
                  : [],
              )
              .join(", ") || "clear"),
        ),
        choices: options(p, b, cards, state.pack, seat, role === "dm"),
      };
    }
  }
  if (state.pending)
    view.pending = {
      proposalId: state.pending.proposalId,
      label: scene.actions.find((a) => a.id === state.pending?.action)!.label,
    };
  if (role === "dm") view.note = scene.dm.secret;
  return view;
}
