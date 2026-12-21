import { z } from "zod";
import type { Campaign } from "../../engine/content";
import { initial, project, resolve } from "../../engine/game";

export const practiceRules = z.strictObject({
  minimumGuests: z.int().min(2).max(6).default(2),
});
export const preset = z.strictObject({
  version: z
    .string()
    .regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,63}$/)
    .refine((v) => v !== "practice-v1"),
  minimumGuests: z.int().min(2).max(6),
});

// Both bots see only the choices projected for their roles. Fork the same
// checkpoint for the take-action and skip paths without touching a live room.
export function simulate(pkg: Campaign, checkpoint = initial(pkg)) {
  function run(take: boolean) {
    let state = structuredClone(checkpoint);
    let steps = 0;
    const seen = new Set<string>();
    while (steps < 256) {
      const guest = project(pkg, state, "guest", steps);
      const dm = project(pkg, state, "dm", steps);
      if (dm.terminal) return { result: "finished", steps };
      const key = JSON.stringify([
        state.scene,
        state.facts,
        state.pack,
        state.pending?.action,
      ]);
      if (seen.has(key)) return { result: "cycle", steps };
      seen.add(key);
      const envelope = {
        sceneVisit: state.visit,
        observedSeq: String(steps),
        commandId:
          "00000000-0000-4000-8000-" + String(steps + 1).padStart(12, "0"),
      };
      const next =
        take && dm.pending
          ? resolve(pkg, state, "dm", {
              ...envelope,
              type: "confirm",
              proposalId: dm.pending.proposalId,
            })
          : take && guest.actions.length
            ? resolve(pkg, state, "guest", {
                ...envelope,
                type: "propose",
                action: guest.actions[0].id,
              })
            : dm.exits.length
              ? resolve(pkg, state, "dm", {
                  ...envelope,
                  type: "advance",
                  exit: dm.exits[0].index,
                })
              : null;
      if (!next) return { result: "blocked", steps };
      steps++;
      state = next;
    }
    return { result: "limit", steps };
  }
  return { accept: run(true), skip: run(false) };
}
