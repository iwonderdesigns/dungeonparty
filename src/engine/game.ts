import type { Command, Role, View } from "../contracts/game";
import { allowed, type Campaign } from "./content";

export function initial(pkg: Campaign, visit = 1) {
  return {
    scene: pkg.entry,
    visit,
    pack: [] as string[],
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
): State | null {
  if (state.visit !== c.sceneVisit) return null;
  const scene = current(pkg, state);
  if (c.type === "propose") {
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
  if (c.type === "reset") return initial(pkg, state.visit + 1);
  if (c.type === "advance") {
    const exit = scene.exits[c.exit];
    if (!exit || !allowed(exit.requires, state)) return null;
    return { ...state, scene: exit.to, visit: state.visit + 1, pending: null };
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
  for (const e of action.effects) {
    switch (e.type) {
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
  if (state.pending)
    view.pending = {
      proposalId: state.pending.proposalId,
      label: scene.actions.find((a) => a.id === state.pending?.action)!.label,
    };
  if (role === "dm") view.note = scene.dm.secret;
  return view;
}
