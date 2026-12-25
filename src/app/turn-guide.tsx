import type { View } from "../contracts/game";

function guidance(view: View) {
  const { party, pending, actions, exits } = view;
  const dm = view.role === "dm";
  const lead = party?.leadName ?? "The lead player";
  if (view.terminal)
    return ["Adventure complete", "Review the trail", "[data-trail]"];
  if (party && !party.ready)
    return party.canAdd
      ? ["Choose your hero", "Choose hero", "[data-recruit]"]
      : ["Waiting for the party", "See party", "[data-party]"];
  if (party?.combat) {
    const { turn, choices } = party.combat;
    return choices.length
      ? ["Your turn · " + turn, "Choose move", "[data-battle]"]
      : ["Acting now · " + turn, "See battle", "[data-round]"];
  }
  if (pending)
    return dm
      ? ["Your decision · Review the proposal", "Review move", ".dm-ruling"]
      : ["Waiting for the game master", "See proposal", "[data-pending]"];
  if (dm) {
    if (exits.length)
      return ["You can advance the scene", "See exits", "[data-exit]"];
    return ["Waiting for a guest proposal."];
  }
  if (actions.length)
    return [
      party ? "You’re leading · Propose a move" : "Propose a move",
      "See moves",
      "[data-propose]",
    ];
  if (
    view.sceneMap?.pieces.some(
      (p) => p.proposals?.length || p.itemPreview?.canCollect,
    )
  )
    return ["Explore objects on the scene map", "See map", ".mini-map"];
  if (view.leadMoves?.length)
    return [lead + " is leading", "See options", "[data-options]"];
  if (!exits.length)
    return [
      "Discuss the next move with your party",
      "See party",
      "[data-party]",
    ];
  return ["Waiting for the game master to advance", "See exits", "[data-exit]"];
}

export function TurnGuide({ view }: { view: View }) {
  const [prompt, label, selector] = guidance(view);
  return (
    <div
      className={view.role === "dm" ? "goal-status" : "turn-guide"}
      role="region"
      aria-label="Turn guide"
    >
      <div aria-live="polite" aria-atomic="true">
        {view.role === "guest" && (
          <small className="eyebrow">{view.location}</small>
        )}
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
