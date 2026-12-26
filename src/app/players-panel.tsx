import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import type { View } from "../contracts/game";
import type { Intent } from "./table";

const smallestParty = 3;

/** The party beside the scene. One person adds and controls every hero in a
 * rehearsal. In a room, each player sees the others and their own support moves. */
export function PlayersPanel({
  view,
  act,
  sidebar = false,
}: {
  view: View;
  act: (intent: Intent) => void;
  sidebar?: boolean;
}) {
  const { party } = view;
  if (!party) return null;
  const dm = view.role === "dm";
  const shared = party.seat !== undefined;
  const heroes = party.sheets.flatMap((hero, index) => {
    if (!hero) return [];
    const canSupport =
      !dm &&
      party.ready &&
      !view.pending &&
      !party.combat &&
      party.lead !== index &&
      (!shared || index === party.seat);
    // The sidebar already shows this player's own hero.
    if (sidebar && party.seat === index && !canSupport) return [];
    return [{ hero, index, canSupport }];
  });
  if (!heroes.length && party.ready) return null;
  const supports = heroes.some((h) => h.canSupport);
  const missing = Math.max(0, smallestParty - party.sheets.length);
  const recruits = (
    <div className="hero-cards">
      {party.choices.map((card, kind) => (
        <button
          className="hero-card"
          data-recruit={kind}
          key={kind}
          onClick={() => act({ type: "recruit", kind })}
        >
          <strong>
            <PlusIcon aria-hidden="true" weight="bold" /> Add {card.name}
          </strong>
          <span>
            {card.hp} HP · Armor class {card.ac}
          </span>
          <span>{card.attack}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div
      className="players-panel"
      data-party
      tabIndex={-1}
      role="region"
      aria-label="Players"
    >
      <h2>Players</h2>
      {!party.ready && (
        <p role="status">
          {shared
            ? "Each player chooses a hero. Waiting for the party."
            : `${party.sheets.length} of ${smallestParty} heroes added. ` +
              (dm
                ? "Switch to player to add more."
                : `Add ${missing} more to begin.`)}
        </p>
      )}
      {supports && (
        <p>
          The lead proposes the next move. A helper gives the lead a better
          chance if that move needs a roll.
        </p>
      )}
      {heroes.length > 0 && (
        <ul className="hero-cards">
          {heroes.map(({ hero, index, canSupport }) => (
            <li
              className="hero-card"
              key={index}
              data-lead={party.lead === index && !party.combat}
            >
              <small className="eyebrow">
                Hero {index + 1}
                {party.seat === index && " · You"}
                {party.lead === index && !party.combat && " · Lead"}
                {party.helper === index && " · Helping"}
              </small>
              <strong>{hero.name}</strong>
              {hero.detail && (
                <span className="hero-detail">{hero.detail}</span>
              )}
              <span>
                {hero.hp}/{hero.maximum} HP · Armor class {hero.ac}
              </span>
              <span>
                {hero.potion ? "Potion ready" : "Potion used"}
                {hero.position && " · " + hero.position}
                {hero.guard && " · Defending"}
                {!hero.hp && " · Downed"}
              </span>
              {canSupport && (
                <div className="hero-card-actions">
                  <button
                    aria-label={`Lead with hero ${index + 1}`}
                    onClick={() => act({ type: "lead", index })}
                  >
                    Lead
                  </button>
                  {party.helper !== index && (
                    <button
                      aria-label={`Help using hero ${index + 1}`}
                      onClick={() => act({ type: "help", index })}
                    >
                      Help
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {party.canAdd &&
        (party.ready ? (
          <details>
            <summary>Add another hero (up to 6)</summary>
            {recruits}
          </details>
        ) : (
          <>
            <h3>Add heroes</h3>
            <p>
              Choose three to six. Each hero stands in for one player, and you
              control them all in this rehearsal.
            </p>
            {recruits}
          </>
        ))}
    </div>
  );
}
