"use client";
import { useState, useRef, useEffect } from "react";
import { FieldGuide } from "./field-guide";
import type { View, Command } from "../contracts/game";
export type Intent<T = Exclude<Command, { type: "reset" }>> = T extends Command
  ? Omit<T, "sceneVisit" | "observedSeq" | "commandId">
  : never;
export default function Table({
  catalog,
}: {
  catalog: { id: string; title: string; party: boolean }[];
}) {
  const field = useRef<HTMLFieldSetElement>(null);
  const returnFocus = useRef<string | null>(null);
  const [view, setView] = useState<View>();
  const [report, setReport] =
    useState<Record<"accept" | "skip", { steps: number; result: string }>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<unknown>();
  useEffect(() => {
    if (busy || !returnFocus.current) return;
    const target = field.current?.querySelector<HTMLElement>(
      returnFocus.current,
    );
    (target ?? field.current?.querySelector("h1"))?.focus();
    returnFocus.current = null;
  }, [busy, view]);
  async function send(body: unknown) {
    setReport(undefined);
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
      const data = await res.json();
      const next: View = data.view;
      if (!data.simulation) {
        if (next.pending)
          returnFocus.current =
            next.role === "dm" ? "[data-confirm]" : "[data-switch]";
        else if (next.party?.combat)
          returnFocus.current = next.party.combat.choices.length
            ? "[data-battle]"
            : "[data-switch]";
        else if (next.sceneVisit !== view?.sceneVisit || next.terminal)
          returnFocus.current = "h1";
        else if (next.party && !next.party.ready && next.role === "guest")
          returnFocus.current = "[data-recruit]";
        else if (next.role === "guest")
          returnFocus.current = next.actions.length
            ? "[data-propose]"
            : "[data-switch]";
        else
          returnFocus.current = next.party?.log
            ? "[data-outcome]"
            : "[data-switch]";
      }
      setView(next);
      setReport(data.simulation);
    } catch {
      setRetry(body);
      setError("Connection interrupted. Retry to check the result.");
    } finally {
      setBusy(false);
    }
  }
  function act(intent: Intent | { type: "reset" }) {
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

  return (
    <section aria-busy={busy}>
      {error && <p role="alert">{error}</p>}
      {retry !== undefined && (
        <button disabled={busy} onClick={() => send(retry)}>
          Refresh
        </button>
      )}
      <fieldset ref={field} disabled={busy || retry !== undefined}>
        {!view ? (
          <>
            <small>Local play · One player</small>
            <h1 tabIndex={-1}>Choose your adventure</h1>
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
                <span>
                  {c.title}
                  <span className="block text-sm font-normal">
                    {c.party
                      ? "Party campaign · choose 3–6 heroes"
                      : "Short example · one encounter"}
                  </span>
                </span>{" "}
                <span>→</span>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="role-bar flex flex-wrap items-center justify-between gap-2">
              <small>
                {dm ? "Game master" : "Guest"} · Turn{" "}
                {Number(view.observedSeq) + 1}
              </small>
              <button
                data-switch
                onClick={() => send({ switchTo: dm ? "guest" : "dm" })}
              >
                {dm ? "Switch to guest" : "Switch to DM"}
              </button>
            </div>
            <Scene view={view} act={act} />
            {dm && !view.terminal && (
              <aside className="mt-6">
                <small>Practice bots</small>
                <p>
                  Compare two paths from this turn. Your adventure stays where
                  it is.
                </p>
                <button onClick={() => send({ simulate: view.observedSeq })}>
                  Test both paths
                </button>
                {report && (
                  <div role="status" className="mt-3">
                    {(["accept", "skip"] as const).map((key) => (
                      <div key={key}>
                        {key === "accept"
                          ? "Confirm actions"
                          : "Take the first exit"}{" "}
                        · {report[key].result} after {report[key].steps}{" "}
                        {report[key].steps === 1 ? "move" : "moves"}
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            )}
            <footer>
              {dm && (
                <button onClick={() => act({ type: "reset" })}>
                  Reset adventure
                </button>
              )}{" "}
              <button
                onClick={() => {
                  returnFocus.current = "h1";
                  setView(undefined);
                }}
              >
                Change adventure
              </button>
            </footer>
          </>
        )}
      </fieldset>
    </section>
  );
}

export function Scene({
  view,
  act,
}: {
  view: View;
  act: (intent: Intent) => void;
}) {
  const dm = view.role === "dm";
  const pending = view.pending;
  const party = view.party;
  return (
    <div>
      <FieldGuide view={view} />
      <div aria-live="polite">
        <h1 tabIndex={-1}>{view.title}</h1>
        {view.goal && (
          <div className="scene-goal">
            <small>Current goal</small>
            {view.goal}
          </div>
        )}
        <p className="story whitespace-pre-line">{view.read}</p>
        {view.updates?.map((text, i) => (
          <p key={i}>{text}</p>
        ))}
        {dm && (view.note || !!view.guide?.length) && (
          <aside>
            {view.note && <div>DM only · {view.note}</div>}
            {!!view.guide?.length && (
              <details>
                <summary>
                  Available moves and stakes ({view.guide.length})
                </summary>
                {view.guide.map((a) => (
                  <div className="move-notes" key={a.id}>
                    <b>{a.label}</b>
                    {a.hint && <div>{a.hint}</div>}
                    {a.check && <small>{a.check}</small>}
                  </div>
                ))}
              </details>
            )}
          </aside>
        )}
        <p>Party pack · {view.pack.join(", ") || "Empty"}</p>
        {party && !view.terminal && (
          <div className="mb-6 border-y border-[#524e69] py-4">
            <small>
              Party · {party.heroes.length} seats{" "}
              {party.seat !== undefined && party.seat >= 0
                ? `· You are hero ${party.seat + 1}`
                : ""}
            </small>
            {!party.ready && (
              <p>
                {party.seat === undefined
                  ? "Choose three to six heroes. You control the party during rehearsal."
                  : "Each guest chooses a hero. Waiting for the party."}
              </p>
            )}
            {party.heroes.map((name, index) => (
              <div
                className="flex gap-2 items-center flex-wrap my-2"
                key={index}
              >
                <span className="grow">
                  {name}{" "}
                  {party.lead === index && !party.combat ? " · Lead" : ""}
                </span>
                {!dm &&
                  party.ready &&
                  !pending &&
                  !party.combat &&
                  party.lead !== index &&
                  (party.seat === undefined || index === party.seat) && (
                    <>
                      <button
                        aria-label={`Lead with hero ${index + 1}`}
                        onClick={() => act({ type: "lead", index })}
                      >
                        Lead
                      </button>
                      <button
                        aria-label={`Help using hero ${index + 1}`}
                        onClick={() => act({ type: "help", index })}
                      >
                        Help
                      </button>
                    </>
                  )}
              </div>
            ))}
            {party.ready && !dm && !pending && !party.combat && (
              <p className="text-sm">
                The lead hero proposes moves. Help gives the lead two dice on
                the next check and keeps the higher roll.
              </p>
            )}
            {party.canAdd && (
              <div className="grid sm:grid-cols-2 gap-x-3">
                {party.choices.map((card, kind) => (
                  <button
                    className="text-left"
                    data-recruit
                    key={kind}
                    onClick={() => act({ type: "recruit", kind })}
                  >
                    <strong className="block">
                      {card.name} · {card.hp} HP · {card.ac} AC
                    </strong>
                    <span className="text-sm">{card.attack}</span>
                  </button>
                ))}
              </div>
            )}
            {party.challenge && (
              <small className="mt-4">{party.challenge}</small>
            )}
            {party.log && (
              <p data-outcome tabIndex={-1} role="status">
                {party.log}
              </p>
            )}
            {party.combat && (
              <>
                <small>
                  Round {party.combat.round} · {party.combat.turn}
                </small>
                {party.combat.zones.map((text, i) => (
                  <div key={i}>{text}</div>
                ))}
                <p>{party.combat.pulse}</p>
                {!party.combat.choices.length && (
                  <p>
                    {party.seat === undefined
                      ? dm
                        ? "Switch to guest to play this hero."
                        : "Switch to DM to resolve this opponent."
                      : "Waiting for the current turn."}
                  </p>
                )}
                {party.combat.choices.map((o) => (
                  <button
                    data-battle
                    key={o.id}
                    className="choice"
                    onClick={() => act({ type: "battle", choice: o.id })}
                  >
                    {o.label}
                  </button>
                ))}
              </>
            )}
            {party.ready &&
              !party.combat &&
              !pending &&
              !view.actions.length &&
              !view.exits.length && (
                <p>
                  {dm
                    ? "Waiting for a guest proposal."
                    : "Waiting for the lead hero. You can help or take the lead."}
                </p>
              )}
          </div>
        )}
        {view.terminal ? (
          <strong>Rehearsal complete</strong>
        ) : (
          <>
            {pending && (
              <div className="move-notes">
                <b>Awaiting confirmation · {pending.label}</b>
                {pending.hint && <p>{pending.hint}</p>}
                {pending.check && <small>{pending.check}</small>}
              </div>
            )}
            {pending && dm && (
              <button
                data-confirm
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
                data-propose
                key={a.id}
                className="choice"
                onClick={() => act({ type: "propose", action: a.id })}
              >
                <span>
                  Propose · {a.label}
                  {a.hint && <span className="action-hint">{a.hint}</span>}
                  {a.check && <span className="action-check">{a.check}</span>}
                </span>
              </button>
            ))}
            {view.exits.length > 0 && (
              <small>
                {dm
                  ? pending
                    ? "Leave and cancel proposal"
                    : "Next scene"
                  : "DM can advance"}
              </small>
            )}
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
    </div>
  );
}
