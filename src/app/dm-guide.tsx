import { AdventureImage } from "./adventure-image";
import { ActionGlyph } from "./action-glyph";
import { MoveSummary } from "./move-summary";
import type { View } from "../contracts/game";
import { RichText } from "./rich-text";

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
      <small className="eyebrow">
        {moves.length === 1 ? "Player response" : "Possible player responses"}
      </small>
      {moves.map((move) =>
        pending === move.id ? (
          <div key={move.id}>
            <MoveSummary label={move.label} glyph={move.glyph} />
            <div className="text-(--mint)">Proposed · Review above</div>
          </div>
        ) : (
          // Start collapsed so a long list can be scanned by name and check.
          <details key={move.id} open={moves.length === 1}>
            <summary>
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
            <RichText>{move.hint}</RichText>
            {move.success !== move.hint && (
              <div>
                <b>{move.failure ? "On success" : "On confirmation"}</b>
                <RichText>{move.success}</RichText>
              </div>
            )}
            {move.failure && (
              <div>
                <b>On failure</b>
                <RichText>{move.failure}</RichText>
              </div>
            )}
          </details>
        ),
      )}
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
      <small className="eyebrow">GM only · Scene guide</small>
      {pending && (
        <div tabIndex={-1} className="dm-ruling">
          <small className="eyebrow">Awaiting confirmation</small>
          <h2>
            <ActionGlyph glyph={pending.glyph} /> {pending.label}
          </h2>
          {pending.beforeImage && (
            <AdventureImage
              asset={pending.beforeImage}
              alt=""
              className="action-art"
            />
          )}
          {pending.check && <strong>{pending.check}</strong>}
          {ruling && (
            <dl>
              <dt>{ruling.failure ? "On success" : "On confirmation"}</dt>
              <dd>
                <RichText>{ruling.success}</RichText>
              </dd>
              {ruling.failure && (
                <>
                  <dt>On failure</dt>
                  <dd>
                    <RichText>{ruling.failure}</RichText>
                  </dd>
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
      <RichText>{view.note}</RichText>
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
                <dd className="dm-cue">
                  <RichText>{point.cue}</RichText>
                </dd>
              </dl>
              <Moves moves={point.moves} pending={proposed} />
              <dl>
                <dt>Hidden from players</dt>
                <dd>
                  <RichText>{point.truth}</RichText>
                </dd>
                <dt>How to run this moment</dt>
                <dd>
                  <RichText>{point.trigger}</RichText>
                </dd>
              </dl>
            </details>
          ))}
        </>
      )}
      {!!other.length && <Moves moves={other} pending={proposed} />}
    </aside>
  );
}
