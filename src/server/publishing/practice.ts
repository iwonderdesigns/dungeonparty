import { z } from "zod";
import type { Campaign } from "../../engine/content";
import { initial, project, resolve } from "../../engine/game";

export const practiceRules = z.strictObject({
  minimumGuests: z.int().min(1).max(6).default(1),
});
export const preset = z.strictObject({
  version: z
    .string()
    .regex(/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,63}$/)
    .refine((v) => v !== "practice-v1"),
  minimumGuests: z.int().min(1).max(6),
});

// Both bots see only the choices projected for their roles. Fork the same
// checkpoint for the take-action and skip paths without touching a live room.
export function simulate(pkg: Campaign, checkpoint = initial(pkg)) {
  function run(take: boolean) {
    let state = structuredClone(checkpoint);
    let steps = 0;
    const tried = new Set<string>();
    const seen = new Set<string>();
    while (steps < 256) {
      const guest = project(pkg, state, "guest", steps);
      const dm = project(pkg, state, "dm", steps);
      if (dm.terminal) return { result: "finished", steps };
      const key = JSON.stringify([
        state.party,
        state.scene,
        state.facts,
        state.maps,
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
      const context = { roll: (sides: number) => (take ? sides : 1) };
      const choices = guest.party?.combat?.choices ?? [];
      const battle =
        choices.find((o) => o.id === "objective") ??
        (pkg.scenes.find((s) => s.id === state.scene)?.encounter?.skirmish
          ? choices.find((o) => o.id.startsWith("attack"))
          : undefined) ??
        choices.find((o) => o.id === "move1") ??
        choices[0] ??
        dm.party?.combat?.choices[0];
      const pickup = guest.sceneMap?.pieces.find(
        (p) => p.itemPreview?.canCollect,
      );
      if (pickup && (take || !dm.exits.length)) {
        const next = resolve(
          pkg,
          state,
          "guest",
          { ...envelope, type: "collectMapItem", piece: pickup.id },
          context,
        );
        if (!next) return { result: "blocked", steps };
        steps++;
        state = next;
        continue;
      }
      const proposals =
        guest.sceneMap?.pieces.flatMap((p) => p.proposals ?? []) ?? [];
      const candidate = [...guest.actions, ...proposals].find(
        (action) => !tried.has(state.visit + ":" + action.id),
      );
      if (candidate) tried.add(state.visit + ":" + candidate.id);
      const next =
        guest.party && !guest.party.ready
          ? resolve(
              pkg,
              state,
              "guest",
              {
                ...envelope,
                type: "recruit",
                kind: state.party!.heroes.length % guest.party.choices.length,
              },
              context,
            )
          : battle
            ? resolve(
                pkg,
                state,
                choices.length ? "guest" : "dm",
                { ...envelope, type: "battle", choice: battle.id },
                context,
              )
            : (take || !dm.exits.length) && dm.pending
              ? resolve(
                  pkg,
                  state,
                  "dm",
                  {
                    ...envelope,
                    type: "confirm",
                    proposalId: dm.pending.proposalId,
                  },
                  context,
                )
              : (take || !dm.exits.length) && candidate
                ? resolve(
                    pkg,
                    state,
                    "guest",
                    {
                      ...envelope,
                      type: "propose",
                      action: candidate.id,
                    },
                    context,
                  )
                : dm.exits.length
                  ? resolve(
                      pkg,
                      state,
                      "dm",
                      {
                        ...envelope,
                        type: "advance",
                        exit: dm.exits[0].index,
                      },
                      context,
                    )
                  : null;
      if (!next) return { result: "blocked", steps };
      steps++;
      state = next;
    }
    return { result: "limit", steps };
  }
  return { accept: run(true), skip: run(false) };
}
