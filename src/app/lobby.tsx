"use client";
import { useState } from "react";
import { ancestry, appearance, type Profile } from "../contracts/game";
import type { RoomView } from "../contracts/room";
import { Sheet } from "./field-guide";

export type Setup =
  | { type: "ready"; kind: number; profile: Profile }
  | { type: "edit" | "start" };
function pick<T>(list: readonly T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

export function Invitation({ invite }: { invite: string }) {
  const [message, set] = useState("");
  return (
    <aside
      role="complementary"
      className="campaign-invite"
      aria-label="Campaign invitation"
    >
      <small>Share with players</small>
      <div className="flex items-center justify-between gap-2">
        <code
          className="block text-3xl font-bold tracking-widest"
          data-testid="invite"
        >
          {invite}
        </code>
        <button
          type="button"
          aria-label="Copy invite link"
          title="Copy invite link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                location.origin + "/#join=" + invite,
              );
              set("Link copied");
            } catch {
              set("Copy the code manually.");
            }
          }}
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
            <rect x="8" y="8" width="13" height="13" rx="2" />
            <path
              d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <div className="text-sm text-[#cfcadd]">
        Valid for one hour or until the game starts.
      </div>
      <div role="status" className="text-sm text-[#8ee3cc]">
        {message}
      </div>
    </aside>
  );
}

export function Lobby({
  view,
  act,
}: {
  view: RoomView;
  act: (c: Setup) => void;
}) {
  const { lobby, guests, minimumGuests, role } = view;
  const [kind, choose] = useState(0);
  const [profile, change] = useState<Profile>({
    name: "",
    ancestry: ancestry[0],
    appearance: appearance[0],
  });
  const party = lobby?.party;
  const seat = party?.seat ?? -1;
  const count = party ? party.sheets.filter(Boolean).length : guests;
  const missing = Math.max(0, minimumGuests - guests);
  const waiting = guests - count;
  const canStart = missing === 0 && waiting === 0;
  return (
    <div className="lobby">
      <h1>{view.title}</h1>
      <div
        id="start-progress"
        role="status"
        aria-atomic="true"
        className="start-progress"
      >
        {missing > 0 && (
          <div>
            {missing} more {missing === 1 ? "player needs" : "players need"} to
            join.
          </div>
        )}
        {waiting > 0 && (
          <div>
            {role === "guest" && !party?.sheets[seat]
              ? "Choose your hero below, then select Ready up."
              : guests === 1
                ? "Waiting for the player to ready their hero."
                : `${waiting} of ${guests} players still need to ready up.`}
          </div>
        )}
        {canStart &&
          (role === "dm"
            ? "Everyone is ready. You can start the adventure."
            : "Everyone is ready. Waiting for the game master to start.")}
      </div>
      {role === "dm" && (
        <button
          className="choice"
          aria-describedby="start-progress"
          disabled={!canStart}
          onClick={() => act({ type: "start" })}
        >
          Start adventure →
        </button>
      )}
      {!party && (
        <p>
          This short adventure has no character sheets. Joining means you’re
          ready.
        </p>
      )}
      {lobby &&
        party &&
        seat >= 0 &&
        (!party.sheets[seat] ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act({ type: "ready", kind, profile });
            }}
          >
            <small>Seat {seat + 1} · Create your hero</small>
            <label>
              Hero name
              <input
                required
                maxLength={28}
                pattern="[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'\-]*"
                title="Start with a letter or number. Spaces, apostrophes and hyphens are welcome."
                value={profile.name}
                onChange={(e) => change({ ...profile, name: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["ancestry", "appearance"] as const).map((key) => (
                <label key={key} className="capitalize">
                  {key}
                  <select
                    value={profile[key]}
                    onChange={(e) =>
                      change({ ...profile, [key]: e.target.value })
                    }
                  >
                    {(key === "ancestry" ? ancestry : appearance).map(
                      (item) => (
                        <option key={item}>{item}</option>
                      ),
                    )}
                  </select>
                </label>
              ))}
            </div>
            <p>
              Ancestry and appearance are cosmetic. Your class sets your
              abilities.
            </p>
            <div className="grid grid-cols-2 gap-x-3">
              {lobby.options.map((o, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={kind === i}
                  onClick={() => choose(i)}
                >
                  {o.name} · {o.hp} HP
                </button>
              ))}
            </div>
            <Sheet party={party} index={seat} hero={lobby.options[kind]} />
            <button
              type="button"
              onClick={() => {
                choose(Math.floor(Math.random() * lobby.options.length));
                change({
                  name: pick(["Ash", "Pip", "River", "Moss", "Rue", "Finch"]),
                  ancestry: pick(ancestry),
                  appearance: pick(appearance),
                });
              }}
            >
              Randomize hero
            </button>
            <button className="choice">
              Ready up as {lobby.options[kind].name} →
            </button>
          </form>
        ) : (
          <>
            {!canStart && <p>You’re ready.</p>}
            <button onClick={() => act({ type: "edit" })}>Change hero</button>
          </>
        ))}
      {guests > 0 && (
        <small>
          Party · {count} of {guests} ready
        </small>
      )}

      {Array.from({ length: guests }, (_, i) => {
        const hero = party?.sheets[i];
        return (
          <div key={i} className="border-b border-[#514c68] py-3">
            {hero && party ? (
              <details>
                <summary className="cursor-pointer">
                  {i + 1}. {hero.name} · Ready {seat === i && "· You"}
                </summary>
                <Sheet hero={hero} party={party} index={i} />
              </details>
            ) : (
              <>
                Seat {i + 1} · {party ? "Choosing a hero…" : "Ready"}
              </>
            )}
          </div>
        );
      })}
      {role === "dm" && (
        <>
          {lobby?.prep && (
            <aside>
              <details>
                <summary className="cursor-pointer">
                  DM only · Prepare the opening scene
                </summary>
                <p className="story">{lobby.prep.read}</p>
                {lobby.prep.note}
                {lobby.prep.discoveries?.map((d) => (
                  <p key={d.title}>
                    <strong>{d.title}</strong> · {d.truth}
                    <br />
                    {d.trigger}
                  </p>
                ))}
              </details>
            </aside>
          )}
        </>
      )}
    </div>
  );
}
