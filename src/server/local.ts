import story from "../../campaigns/bellbringers.json";
import { randomInt } from "node:crypto";
import "server-only";
import { roomsEnabled } from "./rooms";
import tower from "../../plans/architecture/examples/copperbell.json";
import train from "../../plans/architecture/examples/midnight-express.json";
import { parseCampaign, type Campaign } from "../engine/content";
import { initial, project, resolve } from "../engine/game";
import { arrive, setRegion } from "../engine/fog";
import type { Atlas, FogState } from "../contracts/fog";
import type { Command, Role, RehearsalRegion } from "../contracts/game";

export function enabled() {
  return (
    (process.env.NODE_ENV === "development" ||
      process.env.NODE_ENV === "test") &&
    process.env.ENABLE_LOCAL_FIXTURES === "1" &&
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV
  );
}
const packages =
  enabled() || roomsEnabled() ? [story, tower, train].map(parseCampaign) : [];
export const catalog = packages.map(({ id, title, heroes }) => ({
  id,
  title,
  party: !!heroes,
}));

export class Rehearsal {
  role: Role = "guest";
  seq = 0;
  state: ReturnType<typeof initial>;
  receipts = new Map<string, { intent: string; acceptedSeq: string }>();
  fog?: FogState;
  constructor(
    readonly pkg: Campaign,
    readonly atlas?: { layout: Atlas; artwork: string },
  ) {
    this.state = initial(pkg);
    this.arrive();
  }
  private arrive(from?: string) {
    if (!this.atlas) return;
    const scene = this.state.scene;
    this.fog = arrive(
      this.atlas.layout.regions,
      scene,
      !!this.pkg.scenes.find((s) => s.id === scene)?.terminal,
      from ? this.fog : undefined,
      from,
    );
  }
  view() {
    return project(this.pkg, this.state, this.role, this.seq);
  }
  // No awaits between receipt lookup and commit in the single-process adapter.
  execute(c: Command | RehearsalRegion, { mapPreview = false } = {}) {
    const intent = JSON.stringify([this.role, c]);
    const prior = this.receipts.get(c.commandId);
    if (prior)
      return prior.intent === intent
        ? { acceptedSeq: prior.acceptedSeq, replayed: true }
        : null;
    if (c.observedSeq !== String(this.seq)) return null;
    if (c.type === "setRegion") {
      if (
        this.role !== "dm" ||
        !this.fog ||
        !this.atlas?.layout.regions[c.region] ||
        c.sceneVisit !== this.state.visit ||
        this.view().terminal
      )
        return null;
      this.fog = setRegion(this.fog, c.region, c.visible);
    } else {
      const from = this.state.scene;
      const next = resolve(this.pkg, this.state, this.role, c, {
        mapPreview,
        roll: (sides) => randomInt(1, sides + 1),
      });
      if (!next) return null;
      this.state = next;
      if (c.type === "advance") this.arrive(from);
      if (c.type === "reset") this.arrive();
    }
    const acceptedSeq = String(++this.seq);
    this.receipts.set(c.commandId, { intent, acceptedSeq });
    return { acceptedSeq, replayed: false };
  }
}
const sessions = new Map<string, Rehearsal>();
export function start(id: string) {
  const pkg = packages.find((p) => p.id === id);
  if (!pkg) return;
  const key = crypto.randomUUID();
  const room = new Rehearsal(pkg);
  if (sessions.size >= 64) sessions.delete(sessions.keys().next().value!);
  sessions.set(key, room);
  return { key, room };
}
export function lookup(key: string) {
  return sessions.get(key);
}
