import type { View } from "../contracts/game";

export function DmGuide({
  view,
  confirm,
}: {
  view: View;
  confirm: (proposalId: string) => void;
}) {
  if (view.role !== "dm") return null;
  const { pending, ruling, discoveries = [], guide = [] } = view;
  const points = [...discoveries].sort(
    (a, b) => Number(b.related) - Number(a.related),
  );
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
                {point.title}
                {point.related && <span>Proposed</span>}
                {point.status && <span>{point.status}</span>}
              </summary>
              <dl>
                <dt>Prompt to read aloud</dt>
                <dd className="dm-cue">{point.cue}</dd>
                <dt>Hidden from players</dt>
                <dd>{point.truth}</dd>
                <dt>When to reveal it</dt>
                <dd>{point.trigger}</dd>
              </dl>
            </details>
          ))}
        </>
      )}
      {!!guide.length && (
        <details className="dm-moves">
          <summary>Available moves and stakes ({guide.length})</summary>
          {guide.map((a) => (
            <div className="move-notes" key={a.id}>
              <b>{a.label}</b>
              {a.hint && <div>{a.hint}</div>}
              {a.check && <small>{a.check}</small>}
            </div>
          ))}
        </details>
      )}
    </aside>
  );
}
