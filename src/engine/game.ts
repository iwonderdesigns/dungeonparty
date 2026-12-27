import {
  overlapsHero,
  heroPath,
  fits,
  oriented,
  turnPiece,
  glyphAt,
  type Board,
  type mapChanges,
  type MapView,
} from "../contracts/maps";
import { allowed, type Campaign } from "./content";
import {
  abilityNames,
  diceNotation,
  type Command,
  type Role,
  type View,
  type RollEvent,
  type JournalEntry,
  type rollRequest,
} from "../contracts/game";
import {
  rollCheck,
  options,
  battleTurn,
  startBattle,
  type Die,
  type Party,
} from "./party";
type Context = {
  seat?: number;
  size?: number;
  roll?: Die;
  mapPreview?: boolean;
};
function ready(p: Party, size = 3) {
  return p.heroes.length >= size && p.heroes.every(Boolean);
}

export function initial(pkg: Campaign, visit = 1) {
  return {
    maps: {} as typeof mapChanges._output,
    scene: pkg.entry,
    route: [pkg.entry],
    history: [] as JournalEntry[],
    earlierOmitted: false,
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
    rollRequest: null as null | typeof rollRequest._output,
  };
}
type State = ReturnType<typeof initial>;
function current(pkg: Campaign, state: State) {
  return pkg.scenes.find((s) => s.id === state.scene)!;
}

function place(pkg: Campaign, id: string) {
  const scene = pkg.scenes.find((s) => s.id === id)!;
  return scene.location?.name ?? id.replace(/[-_]/g, " ");
}
// Match only choices already revealed to the party in this location.
function sourceObject(
  history: JournalEntry[],
  location: string,
  label: string,
) {
  return history.findLast(
    (entry) =>
      entry.place === location && entry.inspection?.unlocked.includes(label),
  )?.inspection?.object;
}

function actorName(pkg: Campaign, state: State, index: number) {
  const hero = state.party?.heroes[index];
  return hero && pkg.heroes
    ? (hero.profile?.name ?? "Hero " + (index + 1)) +
        " · " +
        pkg.heroes[hero.kind].name
    : "Guest";
}

function modifier(
  pkg: Campaign,
  state: State,
  { hero, ability }: NonNullable<State["rollRequest"]>,
) {
  const h = state.party?.heroes[hero];
  return h && pkg.heroes && ability
    ? (h.stats ?? pkg.heroes[h.kind].stats)[ability]
    : 0;
}

type Scene = Campaign["scenes"][number];
type Action = Scene["actions"][number];
function eligible(scene: Scene, state: State, action: Action) {
  if (!allowed(action.requires, state) || state.party?.used.includes(action.id))
    return false;
  const b = action.binding;
  if (!b) return true;
  const piece = scene.sceneMap?.pieces.find((p) => p.id === b.piece);
  const progress = state.maps[scene.id]?.[b.piece];
  if (!piece || progress?.collected || (progress?.hidden ?? piece.hidden))
    return false;
  if (progress?.[b.kind] && !b.retry) return false;
  if (b.kind === "inspect") return progress?.inspect !== "success";
  return (
    piece.link?.mode === "collect" &&
    !state.pack.includes(piece.link.item) &&
    (b.inspection !== "required" || progress?.inspect === "success")
  );
}
function inspectedBonus(state: State, action: Action) {
  return (
    action.binding?.inspection === "advantage" &&
    state.maps[state.scene]?.[action.binding.piece]?.inspect === "success"
  );
}
// The party can change in the first scene, between proposals and battles.
function partyOpen(pkg: Campaign, state: State) {
  return state.scene === pkg.entry && !state.pending && !state.party?.combat;
}
// Map changes are stored by hero number, so later heroes move up a number.
function withoutHero(changes: State["maps"][string], index: number) {
  return Object.fromEntries(
    Object.entries(changes).flatMap(([id, change]) => {
      const number = /^hero(\d)$/.exec(id)?.[1];
      if (number === undefined || Number(number) < index) return [[id, change]];
      return Number(number) === index
        ? []
        : [["hero" + (Number(number) - 1), change]];
    }),
  );
}
function hasCollection(scene: Scene, piece: string) {
  return scene.actions.some(
    (a) => a.binding?.piece === piece && a.binding.kind === "collect",
  );
}

// Record only resolved, public events. Proposals stay visible as pending until
// confirmation or departure. Retries are intercepted by the session adapters.
export function resolve(
  pkg: Campaign,
  state: State,
  role: Role,
  c: Command,
  context: Context = {},
): State | null {
  if (
    c.type === "rotateMapPiece" ||
    c.type === "moveMapPiece" ||
    c.type === "setMapVisibility" ||
    c.type === "resetMapPositions"
  ) {
    const scene = current(pkg, state),
      m = scene.sceneMap;
    if (
      role !== "dm" &&
      (c.type !== "moveMapPiece" ||
        c.piece !== "hero" + explorationSeat(state, context))
    )
      return null;
    if (!m || scene.terminal || c.sceneVisit !== state.visit) return null;
    const changes = { ...state.maps[state.scene] };
    const board = mapView(pkg, state, m, "dm", context);
    const visible = board.pieces;
    // Keep displaced heroes in place when the obstacle moves away.
    for (const p of visible) {
      if (!p.id.startsWith("hero")) continue;
      const stored = changes[p.id];
      const start = m.starts[Number(p.id.slice(4))];
      if (p.x !== (stored?.x ?? start.x) || p.y !== (stored?.y ?? start.y))
        changes[p.id] = { x: p.x, y: p.y };
    }
    if (c.type === "resetMapPositions") {
      for (const [key, change] of Object.entries(changes)) {
        // Only reset placement. Keep discoveries, visibility and traps resolved.
        const restored = { ...change };
        delete restored.x;
        delete restored.y;
        delete restored.rotation;
        changes[key] = restored;
      }
    } else {
      const piece = pieces(pkg, state, m, context.size).find(
        (p) => p.id === c.piece,
      );
      if (!piece) return null;
      const previous = changes[piece.id];
      const currentPiece = {
        ...piece,
        x: previous?.x ?? piece.x,
        y: previous?.y ?? piece.y,
        hidden: previous?.hidden ?? piece.hidden,
        ...oriented(piece, previous?.rotation),
      };
      if (c.type === "rotateMapPiece") {
        if (!piece.movable || piece.id.startsWith("hero")) return null;
        const next = turnPiece(m, currentPiece, c.direction);
        if (!next) return null;
        changes[piece.id] = {
          ...previous,
          x: next.x,
          y: next.y,
          rotation: next.rotation,
        };
      } else if (c.type === "moveMapPiece") {
        if (!piece.movable || !fits(m, { ...currentPiece, x: c.x, y: c.y }))
          return null;
        changes[piece.id] = { ...previous, x: c.x, y: c.y };
      } else {
        if (piece.id.startsWith("hero")) return null;
        if (
          c.hidden &&
          state.pending &&
          scene.actions.find((a) => a.id === state.pending?.action)?.binding
            ?.piece === piece.id
        )
          return null;
        changes[piece.id] = { ...previous, hidden: c.hidden };
      }
    }
    if (c.type === "moveMapPiece" || c.type === "rotateMapPiece") {
      const current = visible.find((p) => p.id === c.piece)!;
      if (
        c.type === "moveMapPiece" &&
        current.id.startsWith("hero") &&
        !heroPath(board, current, c)
      )
        return null;
      const change = changes[c.piece];
      if (
        overlapsHero(visible, {
          ...current,
          ...change,
          ...oriented(current, change.rotation),
        })
      )
        return null;
    }
    return { ...state, maps: { ...state.maps, [state.scene]: changes } };
  }
  const rolls: RollEvent[] = [];
  const outcome = apply(pkg, state, role, c, context, rolls);
  if (!outcome) return null;
  const { next, successImage } = outcome;
  if (
    c.type === "reset" ||
    c.type === "propose" ||
    c.type === "requestRoll" ||
    c.type === "cancelRoll"
  )
    return next;
  const scene = current(pkg, state);
  const p = next.party;
  let inspection: JournalEntry["inspection"];
  let actor = role === "dm" ? "GM" : "Player",
    action = "",
    result = "";
  switch (c.type) {
    case "collectMapItem":
      actor = actorName(pkg, state, explorationSeat(state, context) ?? 0);
      action = "Collected " + next.pack.at(-1)!.replaceAll("_", " ");
      result = "Added to party inventory.";
      break;
    case "recruit": {
      const index = context.seat ?? p!.heroes.length - 1;
      actor = actorName(pkg, next, index);
      action = "Joined the party";
      result = p!.heroes[index]!.hp + " HP · 1 potion";
      break;
    }
    case "dismiss":
      actor = actorName(pkg, state, c.index);
      action = "Left the party";
      result = "Removed from this rehearsal.";
      break;
    case "lead":
    case "help":
      actor = actorName(pkg, state, c.index);
      action = c.type === "lead" ? "Took the lead" : "Offered help";
      result =
        c.type === "lead"
          ? "Ready to propose the next move."
          : "Advantage on the next check.";
      break;
    case "roll": {
      const request = state.rollRequest!;
      actor = actorName(pkg, state, request.hero);
      action =
        request.reason ??
        (request.ability
          ? abilityNames[request.ability] + " check"
          : "Roll for the GM");
      result = p!.log;
      break;
    }
    case "advance":
      action = scene.exits[c.exit].label;
      result =
        (state.pending
          ? "Cancelled “" +
            scene.actions.find((a) => a.id === state.pending!.action)!.label +
            "”. "
          : "") +
        "Arrived at " +
        place(pkg, next.scene) +
        ".";
      next.route = [...state.route, next.scene].slice(-100);
      break;
    case "confirm": {
      const chosen = scene.actions.find((a) => a.id === state.pending!.action)!;
      actor = actorName(pkg, state, state.party?.lead ?? 0);
      action = chosen.label;
      const binding = chosen.binding;
      const piece =
        binding?.kind === "inspect"
          ? scene.sceneMap!.pieces.find((p) => p.id === binding.piece)
          : undefined;
      // A collectible can still conceal its reward after inspection.
      const object = piece
        ? piece.link?.mode === "inspect"
          ? piece.link.item.replaceAll("_", " ")
          : piece.name || chosen.label
        : !binding &&
          sourceObject(state.history, place(pkg, state.scene), action);
      if (object) {
        const passed = rolls.find((r) => r.kind === "check")?.passed ?? true;
        inspection = {
          ...(piece ? {} : { followUp: true }),
          ...(context.mapPreview &&
            piece && {
              narration: passed ? chosen.successText : chosen.failureText,
            }),
          seq: c.observedSeq,
          object,
          passed,
          unlocked: scene.actions
            .filter(
              (a) =>
                !a.binding &&
                !eligible(scene, state, a) &&
                eligible(scene, next, a),
            )
            .map((a) => a.label),
        };
      }
      const log = p?.log ?? chosen.successText ?? "";
      const parts = [
        log === action
          ? ""
          : log.startsWith(action + " · ")
            ? log.slice(action.length + 3)
            : log,
      ];
      // Map previews show new items in expanded inventory cards.
      if (!context.mapPreview) {
        for (const item of next.pack)
          if (!state.pack.includes(item)) parts.push("Gained " + item);
      }
      for (const item of state.pack)
        if (!next.pack.includes(item))
          parts.push("Spent " + item.replaceAll("_", " "));
      if (scene.challenge && (chosen.progress || chosen.check?.job))
        parts.push(
          "Progress " +
            p!.progress +
            "/" +
            scene.challenge.target +
            " · Setbacks " +
            p!.setbacks +
            "/" +
            scene.challenge.limit,
        );
      result =
        parts.filter(Boolean).join(" · ") ||
        (context.mapPreview ? "" : "Confirmed by the GM.");
      break;
    }
    case "battle": {
      const party = state.party!,
        combat = party.combat!;
      if (role === "guest")
        actor = actorName(pkg, state, combat.order[combat.turn]);
      action = options(
        party,
        scene.encounter!,
        pkg.heroes!,
        state.pack,
        context.seat,
        role === "dm",
      ).find((o) => o.id === c.choice)!.label;
      result = p!.log;
      break;
    }
  }
  const event: JournalEntry = {
    place: place(pkg, state.scene),
    actor,
    action,
    result,
  };
  if (inspection) event.inspection = inspection;
  if (rolls.length) event.rolls = rolls;
  if (successImage) event.successImage = successImage;
  if (outcome.failureImage) event.failureImage = outcome.failureImage;
  next.history = [...state.history.slice(-255), event];
  next.earlierOmitted = state.earlierOmitted || state.history.length >= 256;
  return next;
}
function apply(
  pkg: Campaign,
  state: State,
  role: Role,
  c: Command,
  context: Context,
  rolls: RollEvent[],
): { next: State; successImage?: string; failureImage?: string } | null {
  if (
    state.visit !== c.sceneVisit ||
    c.type === "rotateMapPiece" ||
    c.type === "moveMapPiece" ||
    c.type === "setMapVisibility" ||
    c.type === "resetMapPositions"
  )
    return null;
  const scene = current(pkg, state);
  if (role === "dm" && c.type === "reset")
    return { next: initial(pkg, state.visit + 1) };
  const party = state.party ? structuredClone(state.party) : undefined;
  const { seat, size, roll } = context;
  // Observe the injected die once per draw. Presentation never supplies entropy.
  function record(event: RollEvent): Die {
    return (sides) => {
      const value = roll!(sides);
      if (!event.dice.length) rolls.push(event);
      event.dice.push({ sides, value });
      return value;
    };
  }
  function initiative(p: Party, battle: NonNullable<Scene["encounter"]>) {
    const event: RollEvent = {
      seq: c.observedSeq,
      kind: "initiative",
      dice: [],
      text: battle.objective,
    };
    startBattle(p, battle, pkg.heroes!, record(event));
    event.dice.forEach((die, i) => {
      die.label =
        i < p.heroes.length
          ? actorName(pkg, state, i)
          : battle.enemies[i - p.heroes.length].name;
    });
  }
  if (c.type === "recruit") {
    if (
      !party ||
      role !== "guest" ||
      !partyOpen(pkg, state) ||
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
    return { next: { ...state, party } };
  }
  if (c.type === "dismiss") {
    // In a room each hero belongs to a seat, so only a rehearsal can remove one.
    if (
      !party?.heroes[c.index] ||
      role !== "guest" ||
      seat !== undefined ||
      !partyOpen(pkg, state)
    )
      return null;
    party.heroes.splice(c.index, 1);
    if (party.lead === c.index) {
      party.lead = 0;
      party.helper = null;
    } else {
      if (party.lead > c.index) party.lead--;
      if (party.helper === c.index) party.helper = null;
      else if (party.helper !== null && party.helper > c.index) party.helper--;
    }
    const changes = state.maps[state.scene];
    return {
      next: {
        ...state,
        party,
        // Heroes move up a number, so an open request could reach the wrong one.
        rollRequest: null,
        maps: changes
          ? { ...state.maps, [state.scene]: withoutHero(changes, c.index) }
          : state.maps,
      },
    };
  }
  if (scene.terminal) return null;
  if (party && !ready(party, size)) return null;
  if (c.type === "requestRoll") {
    if (role !== "dm" || state.rollRequest || !party?.heroes[c.hero])
      return null;
    const { hero, ability, dc, dice, reason } = c;
    return {
      next: {
        ...state,
        rollRequest: {
          hero,
          ability,
          dc,
          dice,
          reason,
          requestId: c.commandId,
        },
      },
    };
  }
  if (c.type === "roll" || c.type === "cancelRoll") {
    const request = state.rollRequest;
    if (!party || request?.requestId !== c.requestId) return null;
    if (c.type === "cancelRoll")
      return role === "dm" ? { next: { ...state, rollRequest: null } } : null;
    if (
      role !== "guest" ||
      !roll ||
      (seat !== undefined && seat !== request.hero)
    )
      return null;
    const { ability, dc } = request;
    const event: RollEvent = {
      seq: c.observedSeq,
      kind: "request",
      dice: [],
      dc,
      skill: ability && abilityNames[ability],
      roller: actorName(pkg, state, request.hero),
    };
    const values = request.dice.map(record(event));
    const bonus = modifier(pkg, state, request);
    const total = values.reduce((sum, value) => sum + value, bonus);
    event.total = total;
    if (dc !== undefined) event.passed = total >= dc;
    party.log = [
      ability && abilityNames[ability],
      diceNotation(request.dice) + " (" + values.join(", ") + ")",
      ability && (bonus < 0 ? "−" : "+") + Math.abs(bonus),
      dc === undefined ? "Total " + total : total + " vs DC " + dc,
      dc !== undefined && (event.passed ? "Success" : "Setback"),
    ]
      .filter(Boolean)
      .join(" · ");
    return { next: { ...state, party, rollRequest: null } };
  }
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
    const index = party.combat.order[party.combat.turn];
    const event: RollEvent = {
      seq: c.observedSeq,
      kind: "attack",
      dice: [],
      roller:
        index < party.heroes.length
          ? actorName(pkg, state, index)
          : scene.encounter.enemies[index - party.heroes.length].name,
    };
    const strike = battleTurn(
      party,
      scene.encounter,
      pkg.heroes,
      c.choice,
      record(event),
      facts,
    );
    if (strike) event.passed = strike.passed;
    if (strike?.save) {
      event.kind = "save";
      event.roller = strike.save.roller;
      event.total = strike.save.total;
      event.dc = strike.save.dc;
      if (event.dice[1]) event.dice[1].label = "Damage";
    }
    return { next: { ...state, party, facts } };
  }
  if (party?.combat) return null;
  if (c.type === "collectMapItem") {
    const piece = scene.sceneMap?.pieces.find((p) => p.id === c.piece);
    const changes = state.maps[state.scene];
    const change = changes?.[c.piece];
    if (
      role !== "guest" ||
      state.pending ||
      piece?.link?.mode !== "collect" ||
      hasCollection(scene, c.piece) ||
      change?.collected ||
      (change?.hidden ?? piece.hidden) ||
      state.pack.includes(piece.link.item)
    )
      return null;
    return {
      next: {
        ...state,
        pack: [...state.pack, piece.link.item],
        maps: {
          ...state.maps,
          [state.scene]: { ...changes, [c.piece]: { collected: true } },
        },
      },
    };
  }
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
    return { next: { ...state, party } };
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
      !eligible(scene, state, action)
    )
      return null;
    return {
      next: {
        ...state,
        pending: { action: c.action, proposalId: c.commandId },
      },
    };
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
      next: {
        ...state,
        party,
        scene: exit.to,
        visit: state.visit + 1,
        pending: null,
        rollRequest: null,
      },
    };
  }
  if (state.pending?.proposalId !== c.proposalId) return null;
  const action = scene.actions.find((a) => a.id === state.pending?.action);
  if (!action || !eligible(scene, state, action)) return null;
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
      const leader = party.heroes[party.lead]!;
      const card = pkg.heroes[leader.kind];
      const bonus = action.check.advantage;
      const event: RollEvent = {
        seq: c.observedSeq,
        kind: "check",
        dice: [],
        skill: action.check.skill,
        dc: action.check.dc,
      };
      const outcome = rollCheck(
        action.check,
        leader.stats ? { ...card, stats: leader.stats } : card,
        party.helper !== null ||
          inspectedBonus(state, action) ||
          !!(bonus && state.facts[bonus]),
        record(event),
      );
      event.total = outcome.total;
      event.passed = outcome.passed;
      event.text = outcome.passed ? action.successText : action.failureText;
      if (bonus && (party.helper === null || action.check.consumeWithHelp))
        next.facts[bonus] = false;
      party.helper = null;
      passed = outcome.passed;
      party.log = outcome.log;
      if (!action.binding) party.used.push(action.id);
    } else party.log = action.label;
    const text = passed ? action.successText : action.failureText;
    // The preview shows these outcomes on the object itself. Keep the roll
    // and effects in its status, and retain full narration in regular play.
    const shownOnPiece =
      context.mapPreview &&
      (action.binding?.kind === "inspect" ||
        (action.binding?.kind === "collect" &&
          !passed &&
          !action.binding.collectOnFailure));
    if (text && !shownOnPiece) party.log += " · " + text;
    if (action.fight) {
      if (!scene.encounter || !roll) return null;
      initiative(party, scene.encounter);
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
  const binding = action.binding;
  const changes = { ...state.maps[state.scene] };
  if (binding) {
    const { piece, kind } = binding;
    const record = { ...changes[piece] };
    if (kind === "inspect") record.inspect = passed ? "success" : "failure";
    else if (passed || binding.collectOnFailure) {
      const linked = scene.sceneMap?.pieces.find((p) => p.id === piece)?.link;
      if (!linked || linked.mode !== "collect") return null;
      next.pack.push(linked.item);
      record.collected = true;
    } else record.collect = "failure";
    changes[piece] = record;
    next.maps = { ...state.maps, [state.scene]: changes };
  }
  for (const e of passed ? action.effects : (action.failure ?? [])) {
    switch (e.type) {
      case "damageLead": {
        if (!party) return null;
        const lead = party.heroes[party.lead]!;
        const damage = Math.min(e.amount, Math.max(0, lead.hp - 1));
        lead.hp -= damage;
        party.log +=
          " · " + damage + " damage to the lead hero (" + lead.hp + " HP left)";
        break;
      }
      case "revealPiece": {
        changes[e.piece] = { ...changes[e.piece], hidden: false };
        next.maps = { ...state.maps, [state.scene]: changes };
        break;
      }
      case "encounter": {
        if (!party || !scene.encounter || !pkg.heroes || !roll) return null;
        const result = party.log;
        initiative(party, scene.encounter);
        party.log = result + " · " + party.log;
        break;
      }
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
  return {
    next,
    successImage: passed ? action.successImage : undefined,
    failureImage: passed ? undefined : action.failureImage,
  };
}

// Solo rehearsal has no assigned seats. Follow the current lead there.
function explorationSeat(state: State, context: Context) {
  return (
    context.seat ??
    (context.size === undefined ? (state.party?.lead ?? 0) : undefined)
  );
}

function pieces(pkg: Campaign, state: State, m: Board, size = 1) {
  const heroes =
    state.party?.heroes ?? Array.from({ length: size }, () => true);
  return [
    ...m.pieces.filter((p) => !state.maps[state.scene]?.[p.id]?.collected),
    ...heroes.flatMap((h, i) =>
      h
        ? [
            {
              ...glyphAt("Hero", m.starts[i].x, m.starts[i].y, "hero" + i),
              name: state.party
                ? actorName(pkg, state, i)
                : "Player " + (i + 1),
            },
          ]
        : [],
    ),
  ];
}
function mapView(
  pkg: Campaign,
  state: State,
  m: Board,
  role: Role,
  context: Context,
  actions: View["actions"] = [],
): MapView {
  const seat = role === "guest" ? explorationSeat(state, context) : undefined;
  const { width, height, ground, build } = m;
  const scene = current(pkg, state);
  const proposalsByPiece = new Map<
    string,
    NonNullable<MapView["pieces"][number]["proposals"]>
  >();
  const pending =
    state.pending && scene.actions.find((a) => a.id === state.pending?.action);
  const awards = new Map<
    string,
    Pick<View["actions"][number], "id" | "label">[]
  >();
  for (const summary of actions) {
    const { id, label } = summary;
    const action = scene.actions.find((a) => a.id === id);
    if (action?.binding) {
      const key = action.binding.piece;
      const list = proposalsByPiece.get(key) ?? [];
      list.push({ ...summary, kind: action.binding.kind });
      proposalsByPiece.set(key, list);
      continue;
    }
    for (const effect of action?.effects ?? []) {
      if (effect.type !== "givePartyItem") continue;
      const proposals = awards.get(effect.item) ?? [];
      proposals.push({ id, label });
      awards.set(effect.item, proposals);
    }
  }
  const result: MapView = { width, height, ground, build, pieces: [] };
  for (const p of pieces(pkg, state, m, context.size)) {
    const change = state.maps[state.scene]?.[p.id];
    const hidden = change?.hidden ?? p.hidden;
    if (role === "guest" && hidden) continue;
    const { id, sprite, name, description, movable } = p;
    const { w, h, rotation } = oriented(p, change?.rotation);
    const link = p.link;
    const preview =
      link && link.mode !== "action" && !hidden
        ? {
            name: link.item.replaceAll("_", " "),
            image: pkg.itemImages?.[link.item],
            ...visibleDescription(pkg, link.item, role),
            canCollect:
              link.mode === "collect" &&
              !hasCollection(scene, id) &&
              role === "guest" &&
              !scene.terminal &&
              !state.pending &&
              !state.pack.includes(link.item) &&
              (!state.party ||
                (ready(state.party, context.size) && !state.party.combat)),
          }
        : undefined;
    // Only offer already eligible moves. Never reveal the reward before success.
    const proposals = [
      ...(proposalsByPiece.get(id) ?? []),
      ...(link?.mode === "action" && !hidden
        ? (awards.get(link.item) ?? [])
        : []),
    ];
    const inspection =
      change?.inspect &&
      scene.actions.find(
        (a) => a.binding?.piece === id && a.binding.kind === "inspect",
      );
    const failed =
      change?.collect === "failure"
        ? scene.actions.find(
            (a) => a.binding?.piece === id && a.binding.kind === "collect",
          )
        : change?.inspect === "failure"
          ? inspection
          : undefined;
    result.pieces.push({
      ...(pending?.binding?.piece === id && { pendingAction: pending.label }),
      ...(inspection &&
        change?.inspect === "success" && {
          discovery: {
            text: inspection.successText ?? "Inspection complete.",
            image: inspection.successImage,
          },
        }),
      ...(failed && {
        interactionResult: {
          text: failed.failureText ?? "The attempt failed.",
          image: failed.failureImage,
        },
      }),
      ...(preview && { itemPreview: preview }),
      ...(proposals.length && { proposals }),
      id,
      sprite,
      ...(p.symbol && { symbol: p.symbol }),
      ...(p.image && { image: p.image }),
      w,
      h,
      name,
      description,
      movable: movable && (role === "dm" || id === "hero" + seat),
      rotation,
      x: change?.x ?? p.x,
      y: change?.y ?? p.y,
      mine: id === "hero" + seat,
      ...(role === "dm" ? { hidden, notes: p.notes } : {}),
    });
  }
  // Legacy starts, resets and newly revealed scenery may cover a hero.
  // Reserve valid positions first so displaced heroes never take another seat’s spot.
  const reserved = result.pieces.filter((p) => !p.id.startsWith("hero"));
  const displaced = [];
  for (const p of result.pieces) {
    if (!p.id.startsWith("hero")) continue;
    if (overlapsHero(reserved, p)) displaced.push(p);
    else reserved.push(p);
  }
  for (const p of displaced) {
    let best = Infinity;
    const origin = { x: p.x, y: p.y };
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const distance = Math.abs(x - origin.x) + Math.abs(y - origin.y);
        if (distance < best && !overlapsHero(reserved, { ...p, x, y })) {
          best = distance;
          p.x = x;
          p.y = y;
        }
      }
    reserved.push(p);
  }
  return result;
}
function visibleDescription(pkg: Campaign, item: string, role: Role) {
  const details = pkg.itemDescriptions?.[item];
  if (role === "dm") return details;
  if (details?.description) return { description: details.description };
}

function visibleInventory(
  pkg: Campaign,
  state: State,
  role: Role,
): Pick<View, "image" | "itemImages" | "itemDescriptions"> {
  const image = current(pkg, state).image;
  let itemImages: Record<string, string> | undefined;
  let itemDescriptions: View["itemDescriptions"];
  for (const item of state.pack) {
    const asset = pkg.itemImages?.[item];
    if (asset) (itemImages ??= {})[item] = asset;
    const details = visibleDescription(pkg, item, role);
    if (details) (itemDescriptions ??= {})[item] = details;
  }
  return { image, itemImages, itemDescriptions };
}

// Older snapshots kept the check and its public text but no follow-up marker.
// Recover those results without consulting unpublished action outcomes.
function journal(history: JournalEntry[]) {
  return history.map((entry, index) => {
    if (!entry.inspection) {
      const check = entry.rolls?.find((r) => r.kind === "check");
      if (check && check.passed !== undefined) {
        const object = sourceObject(
          history.slice(0, index),
          entry.place,
          entry.action,
        );
        if (object)
          return {
            ...entry,
            inspection: {
              object,
              seq: check.seq,
              passed: check.passed,
              followUp: true,
              unlocked: [],
            },
          };
      }
    }
    return { ...entry };
  });
}

export function project(
  pkg: Campaign,
  state: State,
  role: Role,
  seq: number,
  context: Context = {},
): View {
  const scene = current(pkg, state);
  const available = scene.actions
    .filter((a) => eligible(scene, state, a))
    .map((a) => {
      const card = state.party?.heroes[state.party.lead];
      const hero = card && pkg.heroes?.[card.kind];
      const rule = a.check;
      const bonus =
        rule && hero
          ? (card.stats ?? hero.stats)[rule.ability] +
            (hero.trained.includes(rule.skill) ? 2 : 0)
          : 0;
      const advantage =
        rule &&
        (state.party?.helper != null ||
          inspectedBonus(state, a) ||
          (rule.advantage && state.facts[rule.advantage]));
      return {
        id: a.id,
        label: a.label,
        glyph: a.glyph,
        beforeImage: a.beforeImage,
        hint: a.hint,
        check:
          rule && hero
            ? `${hero.name} · ${advantage ? "Best of two d20" : "d20"} ${bonus < 0 ? "−" : "+"} ${Math.abs(bonus)} · Need ${rule.dc}`
            : undefined,
      };
    });
  const view: View = {
    ...visibleInventory(pkg, state, role),
    location: place(pkg, state.scene),
    goal: scene.goal,
    history: journal(state.history),
    earlierOmitted: state.earlierOmitted,
    route: state.route.map((id, i) => {
      const spot = pkg.scenes.find((s) => s.id === id)!.location;
      return spot
        ? { ...spot }
        : {
            name: place(pkg, id),
            x: 12 + (i % 5) * 19,
            y: 50 + Math.round(20 * Math.sin(i * 2)),
          };
    }),
    role,
    title: pkg.title,
    sceneVisit: state.visit,
    observedSeq: String(seq),
    read: scene.read,
    illustration: scene.illustration ? { ...scene.illustration } : undefined,
    terminal: !!scene.terminal,
    pack: [...state.pack],
    actions: state.pending || role === "dm" ? [] : available,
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
      helper: p.helper ?? undefined,
      leadName: p.heroes[p.lead]?.profile?.name ?? "Hero " + (p.lead + 1),
      seat,
      ready: full,
      log: p.log,
      canAdd:
        role === "guest" &&
        partyOpen(pkg, state) &&
        (seat === undefined ? p.heroes.length < 6 : !p.heroes[seat]),
      canRemove:
        role === "guest" && seat === undefined && partyOpen(pkg, state),
      choices: cards.map(({ name, hp, ac, attack }) => ({
        name,
        hp,
        ac,
        attack,
      })),
      sheets: p.heroes.map((h) => {
        if (!h) return null;
        return sheet(cards[h.kind], h, c && b ? b.zones[h.zone] : undefined);
      }),
    };
    view.party = info;
    if (!full || c) {
      view.actions = [];
      view.exits = [];
    }
    view.actions = view.actions.filter((a) => !p.used.includes(a.id));
    if (role === "guest" && seat !== undefined && seat !== p.lead) {
      if (view.actions.length) view.leadMoves = view.actions;
      view.actions = [];
    }
    if (scene.challenge)
      info.challenge = `Progress ${p.progress}/${scene.challenge.target} · Setbacks ${p.setbacks}/${scene.challenge.limit}`;
    if (c && b) {
      const turn = c.order[c.turn];
      info.combat = {
        round: c.round,
        turn:
          turn < p.heroes.length
            ? (p.heroes[turn]?.profile?.name ?? "Hero " + (turn + 1))
            : b.enemies[turn - p.heroes.length].name + " (GM)",
        pulse: b.skirmish
          ? b.objective
          : c.locked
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
      ...available.find((a) => a.id === state.pending?.action)!,
    };
  if (state.rollRequest)
    view.rollRequest = {
      ...state.rollRequest,
      name: actorName(pkg, state, state.rollRequest.hero),
      modifier: modifier(pkg, state, state.rollRequest),
      mine:
        role === "guest" &&
        (context.seat === undefined || context.seat === state.rollRequest.hero),
    };
  if (role === "dm") {
    view.note = scene.dm.secret;
    // Project the current scene's narration only. Only eligible moves
    // reference the indices of the current DM clues. Keep conditions private.
    view.discoveries = scene.dm.discoveries?.map(
      ({ title, cue, truth, trigger, actions, states }) => ({
        title,
        cue,
        truth,
        trigger,
        status: states.find((s) => allowed(s.when, state))?.status,
        related: !!state.pending && actions.includes(state.pending.action),
      }),
    );
    if (!p?.combat)
      view.guide = available.map((move) => {
        const action = scene.actions.find((a) => a.id === move.id)!;
        const clues =
          scene.dm.discoveries?.flatMap((point, index) =>
            point.actions.includes(move.id) ? [index] : [],
          ) ?? [];
        const challenge = scene.challenge;
        const job = action.check?.job && challenge;
        const success =
          action.successText ??
          (job
            ? "Add one progress."
            : (action.hint ?? "Resolve the proposed move."));
        const failure = action.check
          ? (action.failureText ??
            (job ? "Mark one setback." : "The check fails."))
          : undefined;
        if (state.pending?.action === move.id)
          view.ruling = { success, failure };
        return { ...move, clues, success, failure };
      });
  }
  if (scene.sceneMap)
    view.sceneMap = mapView(
      pkg,
      state,
      scene.sceneMap,
      role,
      context,
      view.actions,
    );
  const boundIds = new Set(
    scene.actions.filter((a) => a.binding).map((a) => a.id),
  );
  view.actions = view.actions.filter((a) => !boundIds.has(a.id));
  if (view.leadMoves)
    view.leadMoves = view.leadMoves.filter((a) => !boundIds.has(a.id));
  return view;
}

type Card = NonNullable<Campaign["heroes"]>[number];
function sheet(
  card: Card,
  h: NonNullable<Party["heroes"][number]>,
  position?: string,
) {
  return {
    name: h.profile?.name ?? card.name,
    detail:
      h.profile &&
      h.profile.ancestry + " " + card.name + " · " + h.profile.appearance,
    hp: h.hp,
    maximum: card.hp,
    ac: card.ac,
    potion: h.potion,
    guard: h.guard,
    stats: { ...(h.stats ?? card.stats) },
    trained: [...card.trained],
    attack: card.attack,
    range:
      (card.ranged ? "Ranged" : "Melee") +
      " · " +
      (card.save ? card.save.toUpperCase() + " save DC 13" : "+5 to hit"),
    damage:
      "1d" +
      card.damage +
      (card.bonus
        ? " " + (card.bonus > 0 ? "+" : "−") + " " + Math.abs(card.bonus)
        : "") +
      (card.weaken ? " · Weakens next attack" : ""),
    position,
  };
}
export function startingSheet(card: Card) {
  return sheet(card, {
    hp: card.hp,
    kind: 0,
    potion: true,
    zone: 0,
    guard: false,
  });
}
