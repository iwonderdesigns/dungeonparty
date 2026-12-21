"use client";
import { useState } from "react";
import type { View, Command } from "../contracts/game";
type Intent<T = Command> = T extends Command
  ? Omit<T, "sceneVisit" | "observedSeq" | "commandId">
  : never;
export default function Table({
  catalog,
}: {
  catalog: { id: string; title: string }[];
}) {
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<unknown>();
  async function send(body: unknown) {
    setBusy(true);
    setError("");
    setRetry(undefined);
    try {
      const res = await fetch("/api/rehearsal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (res.status >= 500) throw Error();
        if (res.status === 409 && view) {
          setRetry({ view: view.role });
          setError("The scene changed. Refresh to see the latest choices.");
        } else {
          setView(undefined);
          setError("Rehearsal unavailable. Start a new one.");
        }
        return;
      }
      setView((await res.json()).view);
    } catch {
      setRetry(body);
      setError("Connection interrupted. Retry to check the result.");
    } finally {
      setBusy(false);
    }
  }
  function act(intent: Intent) {
    if (view)
      void send({
        role: view.role,
        command: {
          ...intent,
          commandId: crypto.randomUUID(),
          observedSeq: view.observedSeq,
          sceneVisit: view.sceneVisit,
        },
      });
  }
  const dm = view?.role === "dm";
  const pending = view?.pending;
  return (
    <section aria-busy={busy}>
      {error && <p role="alert">{error}</p>}
      {retry !== undefined && (
        <button disabled={busy} onClick={() => send(retry)}>
          Refresh
        </button>
      )}
      <fieldset disabled={busy || retry !== undefined}>
        {!view ? (
          <>
            <small>Local play · One player</small>
            <h1>Choose your adventure</h1>
            <p>
              Propose a move as a guest, then switch to the game master to
              decide what happens. Reloading leaves the rehearsal.
            </p>
            {catalog.map((c) => (
              <button
                className="choice"
                key={c.id}
                onClick={() => send({ start: c.id })}
              >
                {c.title} <span>→</span>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <small>
                {dm ? "Game master" : "Guest"} · Turn{" "}
                {Number(view.observedSeq) + 1}
              </small>
              <button onClick={() => send({ switchTo: dm ? "guest" : "dm" })}>
                {dm ? "Switch to guest" : "Switch to DM"}
              </button>
            </div>
            <div aria-live="polite">
              <h1>{view.title}</h1>
              <p className="story">{view.read}</p>
              {view.note && <aside>DM only · {view.note}</aside>}
              <p>Party pack · {view.pack.join(", ") || "Empty"}</p>
              {view.terminal ? (
                <strong>Rehearsal complete</strong>
              ) : (
                <>
                  {pending && <p>Awaiting confirmation · {pending.label}</p>}
                  {pending && dm && (
                    <button
                      className="choice"
                      onClick={() =>
                        act({ type: "confirm", proposalId: pending.proposalId })
                      }
                    >
                      Confirm proposal
                    </button>
                  )}
                  {view.actions.map((a) => (
                    <button
                      key={a.id}
                      className="choice"
                      onClick={() => act({ type: "propose", action: a.id })}
                    >
                      Propose · {a.label}
                    </button>
                  ))}
                  <small>
                    {dm
                      ? pending
                        ? "Leave and cancel proposal"
                        : "Next scene"
                      : "DM can advance"}
                  </small>
                  {view.exits.map((e) =>
                    dm ? (
                      <button
                        className="block"
                        key={e.index}
                        onClick={() => act({ type: "advance", exit: e.index })}
                      >
                        {e.label} →
                      </button>
                    ) : (
                      <p key={e.index}>{e.label}</p>
                    ),
                  )}
                </>
              )}
            </div>
            <footer>
              {dm && (
                <button onClick={() => act({ type: "reset" })}>
                  Reset adventure
                </button>
              )}{" "}
              <button onClick={() => setView(undefined)}>
                Change adventure
              </button>
            </footer>
          </>
        )}
      </fieldset>
    </section>
  );
}
