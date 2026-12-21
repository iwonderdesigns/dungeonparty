import type { View } from "../contracts/game";

function Moves({
  moves,
  pending,
}: {
  moves: NonNullable<View["guide"]>;
  pending?: string;
}) {
  if (!moves.length) return null;
  return (
    <div className="clue-moves">
      <small>
        {moves.length === 1 ? "Player response" : "Possible player responses"}
      </small>
      {moves.map((move) => (
        <div key={move.id}>
          <strong>{move.label}</strong>
          {move.hint && <div>{move.hint}</div>}
          {move.check && <small>{move.check}</small>}
          {pending === move.id ? (
            <div className="text-[#8ee3cc]">Proposed · Review above</div>
          ) : (
            <>
              {move.success !== move.hint && (
                <div>
                  <b>{move.failure ? "On success" : "On confirmation"}</b> ·{" "}
                  {move.success}
                </div>
              )}
              {move.failure && (
                <div>
                  <b>On failure</b> · {move.failure}
                </div>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function DmGuide({
  view,
  confirm,
}: {
  view: View;
  confirm: (proposalId: string) => void;
}) {
  if (view.role !== "dm") return null;
  const { pending, ruling, discoveries = [], guide = [] } = view;
  const points = discoveries
    .map((point, index) => ({
      ...point,
      moves: guide.filter((move) => move.clues.includes(index)),
    }))
    .sort(
      (a, b) =>
        Number(b.related) - Number(a.related) ||
        Number(!!b.moves.length) - Number(!!a.moves.length),
    );
  const other = guide.filter((move) => !move.clues.length);
  const proposed = pending?.id;
  return (
    <aside tabIndex={-1} className="dm-guide" aria-label="Private scene guide">
      <small>DM only · Scene guide</small>
      {pending && (
        <div tabIndex={-1} className="dm-ruling">
          <small>Awaiting confirmation</small>
          <h2>{pending.label}</h2>
          {pending.check && <strong>{pending.check}</strong>}
          {ruling && (
            <dl>
              <dt>{ruling.failure ? "On success" : "On confirmation"}</dt>
              <dd>{ruling.success}</dd>
              {ruling.failure && (
                <>
                  <dt>On failure</dt>
                  <dd>{ruling.failure}</dd>
                </>
              )}
            </dl>
          )}
          <button
            data-confirm
            className="choice"
            onClick={() => confirm(pending.proposalId)}
          >
            Confirm proposal
          </button>
        </div>
      )}
      {view.note && <p>{view.note}</p>}
      {!!points.length && (
        <>
          <h2>Behind the scene</h2>
          {points.map((point, index) => (
            <details
              className="discovery"
              key={view.sceneVisit + ":" + point.title + ":" + point.related}
              open={point.related || (!pending && index === 0)}
            >
              <summary>
                <b>{point.title}</b>
                {!!point.moves.length && !point.related && (
                  <span>
                    {point.moves.length}{" "}
                    {point.moves.length === 1 ? "move" : "moves"}
                  </span>
                )}
                {point.related && <span>Proposed</span>}
                {point.status && <span>{point.status}</span>}
              </summary>
              <dl>
                <dt>Read aloud</dt>
                <dd className="dm-cue">{point.cue}</dd>
              </dl>
              <Moves moves={point.moves} pending={proposed} />
              <dl>
                <dt>Hidden from players</dt>
                <dd>{point.truth}</dd>
                <dt>How to run this moment</dt>
                <dd>{point.trigger}</dd>
              </dl>
            </details>
          ))}
        </>
      )}
      {!!other.length && <Moves moves={other} pending={proposed} />}
    </aside>
  );
}
