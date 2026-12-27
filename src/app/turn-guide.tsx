import { flushSync } from "react-dom";
import type { View } from "../contracts/game";

// Players get the turn panel instead.
function guidance(view: View) {
  const { party, pending, exits } = view;
  if (view.terminal)
    return ["Adventure complete", "Review the trail", "[data-trail]"];
  if (party && !party.ready) return ["Waiting for the party"];
  if (party?.combat) {
    const { turn, choices } = party.combat;
    return choices.length
      ? ["Your turn · " + turn, "Choose move", "[data-battle]"]
      : ["Acting now · " + turn, "See battle", "[data-round]"];
  }
  if (pending)
    return ["Your decision · Review the proposal", "Review move", ".dm-ruling"];
  if (exits.length)
    return ["You can advance the scene", "See exits", "[data-exit]"];
  return ["Waiting for a player proposal."];
}

/** The GM's next step, in the reference rail. */
export function TurnGuide({ view }: { view: View }) {
  const [prompt, label, selector] = guidance(view);
  return (
    <div className="goal-status" role="region" aria-label="Turn guide">
      <div aria-live="polite" aria-atomic="true">
        {prompt}
      </div>
      {selector && (
        <button
          type="button"
          onClick={(event) => {
            const target = event.currentTarget
              .closest("section")
              ?.querySelector<HTMLElement>(selector);
            if (!target) return;
            const tab = target
              .closest("[role=tabpanel][hidden]")
              ?.getAttribute("aria-labelledby");
            if (tab) flushSync(() => document.getElementById(tab)?.click());
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: "start" });
          }}
        >
          {label} ↓
        </button>
      )}
    </div>
  );
}
