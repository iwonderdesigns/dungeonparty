import { useId, type ReactNode } from "react";
import type { View } from "../contracts/game";
import { ActionGlyph, RouteGlyph } from "./action-glyph";
import { AdventureImage } from "./adventure-image";
import { RichText } from "./rich-text";
import type { Intent } from "./table";

type Move = View["actions"][number];

/** The panel appears once a player's party can play. */
export const showsTurnPanel = (view: View) =>
  view.role === "guest" && !view.terminal && (!view.party || view.party.ready);

type Step = { title: string; text?: string; mine: boolean; gm?: boolean };

// One next step at a time, most pressing first. `gm` marks a step that the
// same person takes in GM view during a rehearsal.
function nextStep(view: View, rehearsal: boolean): Step {
  const { party, pending, rollRequest } = view;
  if (rollRequest?.mine)
    return {
      title: "Your turn: roll for the GM",
      mine: true,
    };
  if (party?.combat) {
    const { turn, choices } = party.combat;
    return choices.length
      ? { title: `Your turn: choose what ${turn} does`, mine: true }
      : rehearsal
        ? { title: `Next: play ${turn}`, mine: true, gm: true }
        : {
            title: `${turn} is acting`,
            text: "Wait for your turn.",
            mine: false,
          };
  }
  if (pending)
    return rehearsal
      ? {
          title: "Next: decide as the GM",
          text: "Confirm this move in GM view, or choose another way on.",
          mine: true,
          gm: true,
        }
      : {
          title: "Waiting for the GM to decide",
          text: "The GM is reviewing this move.",
          mine: false,
        };
  if (view.actions.length)
    return {
      title: "Your turn: choose what the party tries",
      text: canExplore(view)
        ? "Open a move to read it, then propose it to the GM. You can also inspect objects on the map."
        : "Open a move to read it, then propose it to the GM.",
      mine: true,
    };
  if (view.leadMoves?.length)
    return {
      title: `${party?.leadName} is choosing a move`,
      text: "Talk over the options. You can help, or take the lead and propose one yourself.",
      mine: false,
    };
  if (canExplore(view))
    return {
      title: "Your turn: explore the scene",
      text: "Move beside an object on the map to inspect it.",
      mine: true,
    };
  if (view.exits.length)
    return rehearsal
      ? {
          title: "Next: choose where to go",
          text: "Pick the next scene in GM view.",
          mine: true,
          gm: true,
        }
      : {
          title: "Waiting for the GM to move on",
          text: "The party has done what it can here.",
          mine: false,
        };
  return {
    title: "Talk it over with your party",
    text: "There is no move to propose right now.",
    mine: false,
  };
}

const canExplore = (view: View) =>
  !!view.sceneMap?.pieces.some(
    (piece) => piece.proposals?.length || piece.itemPreview?.canCollect,
  );

function Moves({
  moves,
  propose,
}: {
  moves: readonly Move[];
  propose?: (id: string) => void;
}) {
  const group = useId();
  return (
    <div className="moves">
      {moves.map((move) => (
        // One row opens at a time, so the list stays short.
        <details key={move.id} name={group} open={moves.length === 1}>
          <summary data-propose={propose ? "" : undefined}>
            <ActionGlyph glyph={move.glyph} /> {move.label}
            {move.check && <span>{move.check}</span>}
          </summary>
          {move.beforeImage && (
            <AdventureImage
              asset={move.beforeImage}
              alt=""
              className="action-art"
            />
          )}
          {move.hint && <RichText>{move.hint}</RichText>}
          {propose && (
            <button
              type="button"
              className="primary"
              onClick={() => propose(move.id)}
            >
              Propose this move
            </button>
          )}
        </details>
      ))}
    </div>
  );
}

/** Tells a player what to do next and holds the controls for it. */
export function TurnPanel({
  view,
  act,
  rehearsal,
  openGm,
  children,
}: {
  view: View;
  act: (intent: Intent) => void;
  rehearsal: boolean;
  openGm?: () => void;
  // The roll request, battle or proposal that the step refers to.
  children?: ReactNode;
}) {
  const title = useId();
  const { party, pending, exits } = view;
  const step = nextStep(view, rehearsal);
  const seat = party?.seat;
  // A roll, battle or proposal comes first, so its controls stand alone.
  const deciding = !view.rollRequest?.mine && !party?.combat && !pending;
  const supporting =
    deciding && party && seat !== undefined && seat >= 0 && party.lead !== seat;
  return (
    <div
      role="region"
      className="turn-panel"
      data-turn
      data-mine={step.mine}
      tabIndex={-1}
      aria-labelledby={title}
    >
      {view.goal && (
        <div className="turn-goal">
          <small className="eyebrow">Current goal</small>
          <RichText>{view.goal}</RichText>
        </div>
      )}
      <div aria-live="polite" aria-atomic="true">
        <h2 id={title}>{step.title}</h2>
        {step.text && <p>{step.text}</p>}
      </div>
      {children}
      {supporting && (
        <div className="turn-support">
          {party.helper === seat ? (
            <p>
              <strong>You’re helping {party.leadName}.</strong> Their next roll
              has a better chance.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => act({ type: "help", index: seat })}
            >
              Help {party.leadName}
            </button>
          )}
          <button
            type="button"
            onClick={() => act({ type: "lead", index: seat })}
          >
            Take the lead
          </button>
        </div>
      )}
      {deciding && view.actions.length > 0 && (
        <Moves
          key={view.sceneVisit}
          moves={view.actions}
          propose={(action) => act({ type: "propose", action })}
        />
      )}
      {deciding && !!view.leadMoves?.length && (
        <Moves key={view.sceneVisit} moves={view.leadMoves} />
      )}
      {step.gm && openGm && (
        <button type="button" className="primary" onClick={openGm}>
          Open GM view
        </button>
      )}
      {deciding && !rehearsal && exits.length > 0 && (
        <div className="turn-exits">
          <small className="eyebrow">The GM can move on to</small>
          {exits.map((exit) => (
            <p key={exit.index}>
              <RouteGlyph /> {exit.label}
            </p>
          ))}
        </div>
      )}
      {deciding && rehearsal && exits.length > 0 && !step.gm && (
        <p>To move on instead, choose the next scene in GM view.</p>
      )}
    </div>
  );
}
