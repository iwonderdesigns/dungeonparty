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
    <aside>
      <small>Campaign code · valid for one hour or until start</small>
      <code
        className="block text-3xl font-bold tracking-widest"
        data-testid="invite"
      >
        {invite}
      </code>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              location.origin + "/#join=" + invite,
            );
            set("Link copied");
          } catch {
            set("Copy the invitation code above instead.");
          }
        }}
      >
        Copy invite link
      </button>{" "}
      {message}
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
  const canStart = guests >= minimumGuests && count === guests;
  return (
    <div className="lobby">
      <h1>{view.title}</h1>
      <p>
        {minimumGuests === 1
          ? "You need one player and a game master to start."
          : `At least ${minimumGuests} guests are needed to start.`}{" "}
        {party
          ? "Everyone must ready their hero."
          : "This short adventure has no character sheets. Joining means you’re ready."}
      </p>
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
            <p>
              You’re ready. The game master will start the adventure for
              everyone.
            </p>
            <button onClick={() => act({ type: "edit" })}>Change hero</button>
          </>
        ))}
      <small aria-live="polite">
        Party · {count} of {guests} ready
      </small>
      {!guests && (
        <p>Share your invitation so players can join on their own devices.</p>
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
          <button
            className="choice"
            disabled={!canStart}
            onClick={() => act({ type: "start" })}
          >
            Start adventure →
          </button>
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
