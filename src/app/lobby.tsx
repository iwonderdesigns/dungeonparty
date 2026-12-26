"use client";
import { IconButton } from "./icon-button";
import { useState } from "react";
import { HeroWizard } from "./hero-wizard";
import type { Profile } from "../contracts/game";
import type { RoomView } from "../contracts/room";
import { Sheet } from "./field-guide";
import { RichText } from "./rich-text";

export type Setup =
  | { type: "ready" | "reroll"; kind: number; profile: Profile }
  | { type: "edit" | "start" };
export function Invitation({ invite }: { invite: string }) {
  const [message, set] = useState("");
  return (
    <aside
      role="complementary"
      className="campaign-invite"
      aria-label="Campaign invitation"
    >
      <small className="eyebrow">Share with players</small>
      <div className="flex items-center justify-between gap-2">
        <code
          className="block text-3xl font-bold tracking-widest"
          data-testid="invite"
        >
          {invite}
        </code>
        <IconButton
          label="Copy invite link"
          hint="Copy the room link to share with your players."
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
        </IconButton>
      </div>
      <div className="text-sm text-(--muted)">
        Valid for one hour or until the game starts.
      </div>
      <div role="status" className="text-sm text-(--mint)">
        {message}
      </div>
    </aside>
  );
}

export function Lobby({
  view,
  act,
  error,
}: {
  view: RoomView;
  error: string;
  act: (c: Setup) => void;
}) {
  const { lobby, guests, minimumGuests, role } = view;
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
      {lobby && party && seat >= 0 && !party.sheets[seat] && (
        <HeroWizard lobby={lobby} act={act} error={error} />
      )}
      {guests > (seat >= 0 ? 1 : 0) && (
        <small className="eyebrow">
          Party · {count} of {guests} ready
        </small>
      )}

      {Array.from({ length: guests }, (_, i) => {
        if (i === seat) return null;
        const hero = party?.sheets[i];
        return (
          <div key={i} className="border-b border-(--panel-edge) py-3">
            {hero && party ? (
              <details>
                <summary className="cursor-pointer">
                  {i + 1}. {hero.name} · Ready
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
                <RichText story>{lobby.prep.read}</RichText>
                <RichText>{lobby.prep.note}</RichText>
                {lobby.prep.discoveries?.map((d) => (
                  <div key={d.title}>
                    <strong>{d.title}</strong>
                    <RichText>{d.truth}</RichText>
                    {d.trigger}
                  </div>
                ))}
              </details>
            </aside>
          )}
        </>
      )}
    </div>
  );
}
