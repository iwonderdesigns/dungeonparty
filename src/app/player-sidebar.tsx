import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { IconButton } from "./icon-button";
import type { RoomView } from "../contracts/room";
import { Sheet } from "./field-guide";

export function PlayerSidebar({
  view,
  edit,
  offline,
  children,
}: {
  view: RoomView;
  edit: () => void;
  offline: boolean;
  children?: React.ReactNode;
}) {
  const party = view.lobby?.party ?? view.scene?.party;
  const seat = party?.seat ?? -1;
  const hero = party?.sheets[seat];
  const title = view.lobby ? "Your character" : "My Character";
  return (
    <aside aria-label={title} className="character-card">
      <div className="flex items-center justify-between gap-2">
        <small className="eyebrow">{title}</small>
        {view.lobby && hero && (
          <IconButton
            label="Change hero"
            hint="Return to hero selection before the game starts."
            disabled={offline}
            onClick={edit}
          >
            <PencilSimpleIcon aria-hidden="true" size={22} />
          </IconButton>
        )}
      </div>
      {party && hero ? (
        <details>
          <summary className="cursor-pointer">
            <strong>{hero.name}</strong>
            {hero.detail && <span className="hero-detail">{hero.detail}</span>}
            <span>
              {view.lobby
                ? "Ready"
                : view.phase === "paused"
                  ? "Paused"
                  : party.combat
                    ? hero.position
                    : party.lead === seat
                      ? "Lead"
                      : "Party member"}{" "}
              · {hero.hp}/{hero.maximum} HP
            </span>
          </summary>
          <Sheet hero={hero} party={party} index={seat} />
        </details>
      ) : (
        <p>Choosing a hero</p>
      )}
      {children}
    </aside>
  );
}
