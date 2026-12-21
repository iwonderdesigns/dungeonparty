import type { RoomView } from "../contracts/room";
import { FieldGuide, Sheet } from "./field-guide";

export function PlayerSidebar({
  view,
  edit,
  offline,
  children,
}: {
  view: RoomView;
  edit: () => void;
  offline: boolean;
  children: React.ReactNode;
}) {
  const party = view.lobby?.party ?? view.scene?.party;
  const seat = party?.seat ?? -1;
  const hero = party?.sheets[seat];
  return (
    <div className="player-sidebar">
      <aside aria-label="Your character" className="character-card">
        <div className="flex items-center justify-between gap-2">
          <small>Your character</small>
          {view.lobby && hero && (
            <button
              className="room-icon"
              type="button"
              aria-label="Change hero"
              title="Change hero"
              disabled={offline}
              onClick={edit}
            >
              <svg
                aria-hidden="true"
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              >
                <path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4" />
              </svg>
            </button>
          )}
        </div>
        {party && hero ? (
          <details>
            <summary className="cursor-pointer">
              <strong>{hero.name}</strong>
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
      {view.scene && view.phase !== "paused" && (
        <FieldGuide view={view.scene} />
      )}
    </div>
  );
}
