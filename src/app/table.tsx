"use client";
import { useState, useRef, useEffect } from "react";
import { ConfirmDialog } from "./dialog";
import { MoveSummary } from "./move-summary";
import { ActionGlyph, RouteGlyph } from "./action-glyph";
import { AdventureImage } from "./adventure-image";
import Image from "next/image";
import { DmGuide } from "./dm-guide";
import { RichText } from "./rich-text";
import { TurnGuide } from "./turn-guide";
import type { AtlasView, FogIntent } from "../contracts/fog";
import type { LiveMap } from "./live-atlas";
import { FieldGuide } from "./field-guide";
import type { View, Command } from "../contracts/game";
export type Intent<T = Exclude<Command, { type: "reset" }>> = T extends Command
  ? Omit<T, "sceneVisit" | "observedSeq" | "commandId">
  : never;
export default function Table({
  transport,
  catalog,
  leave,
}: {
  leave?: () => void;
  transport?: (body: unknown) => Promise<Response>;
  catalog: { id: string; title: string; party: boolean }[];
}) {
  const field = useRef<HTMLFieldSetElement>(null);
  const returnFocus = useRef<string | null>(null);
  const [atlas, setAtlas] = useState<AtlasView>();
  const [view, setView] = useState<View>();
  const [resetting, setResetting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const opened = !!leave;
  useEffect(() => {
    if (opened) field.current?.querySelector("h1")?.focus();
  }, [opened]);
  const [report, setReport] =
    useState<Record<"accept" | "skip", { steps: number; result: string }>>();
  // Serialize writes without dimming the table or stealing map focus during a move.
  const moving = useRef(false);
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
  async function send(body: unknown, movement = false) {
    if (moving.current) return;
    if (!movement) setReport(undefined);
    moving.current = movement;
    if (!movement) {
      setBusy(true);
      setError("");
      setRetry(undefined);
    }
    try {
      const res = transport
        ? await transport(body)
        : await fetch("/api/rehearsal", {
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
          const reason =
            transport && res.status === 422
              ? (await res.json()).message
              : undefined;
          setError(reason || "Rehearsal unavailable. Start a new one.");
        }
        return;
      }
      const data = await res.json();
      const next: View = data.view;
      if (!movement && !data.simulation) {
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
      setAtlas(data.atlas);
      if (!movement) setReport(data.simulation);
    } catch {
      setRetry(body);
      setError("Connection interrupted. Retry to check the result.");
    } finally {
      moving.current = false;
      if (!movement) setBusy(false);
    }
  }
  function act(intent: Intent | FogIntent | { type: "reset" }) {
    if (view)
      void send(
        {
          role: view.role,
          command: {
            ...intent,
            commandId: crypto.randomUUID(),
            observedSeq: view.observedSeq,
            sceneVisit: view.sceneVisit,
          },
        },
        intent.type === "moveMapPiece" || intent.type === "setRegion",
      );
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
            <small className="eyebrow">Local play · One player</small>
            <h1 tabIndex={-1}>Choose your adventure</h1>
            <p>
              Propose a move as a player, then switch to the GM to decide what
              happens. Reloading leaves the rehearsal.
            </p>
            {transport && (
              <p>
                Draft rehearsal skips routes without a destination. Unfinished
                scenes may have no way forward. Use Check before hosting.
              </p>
            )}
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
                      ? "Party adventure · choose 3–6 heroes"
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
              <small className="eyebrow">
                {dm ? "GM" : "Player"} · Turn {Number(view.observedSeq) + 1}
              </small>
              <button
                data-switch
                onClick={() => send({ switchTo: dm ? "guest" : "dm" })}
              >
                {dm ? "Switch to player" : "Switch to GM"}
              </button>
            </div>
            <Scene
              view={view}
              act={act}
              rehearsal
              atlas={
                atlas && transport
                  ? {
                      map: atlas,
                      source: catalog[0].id + "/" + view.role,
                      load: () =>
                        transport({ atlas: view.role, version: atlas.version }),
                      change: dm && !view.terminal ? act : undefined,
                    }
                  : undefined
              }
            />
            {dm && !view.terminal && (
              <aside className="mt-6">
                <small className="eyebrow">Practice bots</small>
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
            {dm && (
              <footer>
                <button onClick={() => setResetting(true)}>
                  Reset adventure
                </button>{" "}
                {catalog.length > 1 && (
                  <button
                    onClick={() => {
                      returnFocus.current = "h1";
                      setView(undefined);
                    }}
                  >
                    Change adventure
                  </button>
                )}
              </footer>
            )}
          </>
        )}
      </fieldset>
      {leave && (
        <footer>
          <button onClick={() => (view ? setLeaving(true) : leave())}>
            Back to rooms
          </button>
        </footer>
      )}
      {leave && leaving && (
        <ConfirmDialog
          danger
          title="Leave this rehearsal?"
          confirm="Leave"
          cancel="Stay"
          onCancel={() => setLeaving(false)}
          onConfirm={leave}
        >
          Your progress in this rehearsal will be lost.
        </ConfirmDialog>
      )}
      {resetting && (
        <ConfirmDialog
          danger
          title="Reset this adventure?"
          confirm="Reset"
          onCancel={() => setResetting(false)}
          onConfirm={() => {
            setResetting(false);
            act({ type: "reset" });
          }}
        >
          The rehearsal starts over from the first scene. Heroes, items and
          progress are cleared.
        </ConfirmDialog>
      )}
    </section>
  );
}

export function Scene({
  atlas,
  rehearsal = false,
  sidebar = false,
  view,
  act,
}: {
  atlas?: LiveMap;
  rehearsal?: boolean;
  sidebar?: boolean;
  view: View;
  act: (intent: Intent) => void;
}) {
  const dm = view.role === "dm";
  const pending = view.pending;
  const party = view.party;
  const latest = view.history.at(-1);
  const shared = party?.seat !== undefined;
  const rehearsingGuest = rehearsal && !dm;
  const exits = rehearsingGuest ? [] : view.exits;
  return (
    <div data-table>
      {shared && !dm && <TurnGuide view={view} />}
      <button
        type="button"
        className="reference-jump"
        onClick={(event) => {
          const target = event.currentTarget
            .closest("section")
            ?.querySelector<HTMLElement>(".reference-tools");
          target?.focus({ preventScroll: true });
          target?.scrollIntoView({ block: "start" });
        }}
      >
        Goal, maps and items ↓
      </button>
      <div aria-live={shared ? undefined : "polite"}>
        <small className="eyebrow">{view.title}</small>
        <h1 className="scene-title" tabIndex={-1}>
          {view.location}
        </h1>
        {view.image && (
          <AdventureImage
            asset={view.image}
            alt={view.location}
            className="scene-art adventure-art"
          />
        )}
        {view.illustration && (
          <Image
            className="scene-art"
            unoptimized
            loading="eager"
            src={`/scenes/${view.illustration.asset}.webp`}
            alt={view.illustration.alt}
            width={view.illustration.width}
            height={view.illustration.height}
          />
        )}
        <RichText story>{view.read}</RichText>
        {view.updates?.map((text, i) => (
          <RichText key={i}>{text}</RichText>
        ))}
        {party?.log && (
          <div data-outcome tabIndex={-1} role="status" aria-atomic="true">
            {latest ? (
              <>
                <small className="eyebrow">Last action · {latest.actor}</small>
                <strong>{latest.action}</strong>
                <small className="eyebrow">Result</small>
                <RichText>{latest.result}</RichText>
                {(latest.successImage || latest.failureImage) && (
                  <AdventureImage
                    asset={latest.successImage ?? latest.failureImage!}
                    alt={
                      (latest.successImage ? "Success · " : "Failure · ") +
                      latest.action
                    }
                    className="action-art"
                  />
                )}
              </>
            ) : (
              <>
                <small className="eyebrow">Last result</small>
                <RichText>{party.log}</RichText>
              </>
            )}
          </div>
        )}
        {dm && (
          <DmGuide
            key={view.sceneVisit}
            view={view}
            confirm={(proposalId) => act({ type: "confirm", proposalId })}
          />
        )}
        {party &&
          !view.terminal &&
          (!dm || !party.ready || party.combat || party.challenge) && (
            <div
              data-party
              tabIndex={-1}
              className={
                rehearsingGuest && pending
                  ? "mb-4 empty:hidden"
                  : "mb-6 border-y border-(--panel-edge) py-4 empty:hidden"
              }
            >
              {!party.ready && (
                <p>
                  {party.seat === undefined
                    ? "Choose three to six heroes. You control the party during rehearsal."
                    : "Each player chooses a hero. Waiting for the party."}
                </p>
              )}
              {!dm &&
                !(rehearsingGuest && pending) &&
                party.heroes.map((name, index) => {
                  const ownHero = sidebar && party.seat === index;
                  const canSupport =
                    party.ready &&
                    !pending &&
                    !party.combat &&
                    party.lead !== index &&
                    (!shared || index === party.seat);
                  if (ownHero && !canSupport) return null;
                  return (
                    <div
                      className="flex gap-2 items-center flex-wrap my-2"
                      key={index}
                    >
                      {!ownHero && (
                        <span className="grow">
                          {name}{" "}
                          {party.lead === index && !party.combat
                            ? " · Lead"
                            : ""}
                        </span>
                      )}
                      {canSupport && (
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
                  );
                })}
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
              {party.challenge &&
                !(party.log && latest?.result.endsWith(party.challenge)) && (
                  <small className="mt-4">{party.challenge}</small>
                )}
              {party.combat && (
                <>
                  <small className="eyebrow" tabIndex={-1} data-round>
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
                          ? "Switch to player to play this hero."
                          : "Switch to GM to resolve this opponent."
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
              {!dm &&
                party.ready &&
                !party.combat &&
                !pending &&
                !view.leadMoves?.length &&
                !view.actions.length &&
                !view.sceneMap?.pieces.some(
                  (p) => p.proposals?.length || p.itemPreview?.canCollect,
                ) &&
                !view.exits.length && (
                  <p>
                    Waiting for the lead hero. You can help or take the lead.
                  </p>
                )}
            </div>
          )}
        {view.terminal ? (
          <strong>
            {shared ? "Adventure complete" : "Rehearsal complete"}
          </strong>
        ) : (
          <>
            {pending && !dm && (
              <div tabIndex={-1} data-pending className="move-notes">
                <MoveSummary
                  prefix="Awaiting confirmation · "
                  label={pending.label}
                  glyph={pending.glyph}
                  image={pending.beforeImage}
                  check={pending.check}
                >
                  {pending.hint && <p>{pending.hint}</p>}
                  {party && (
                    <p>
                      {party.seat === undefined
                        ? "Switch to GM to confirm this move."
                        : "The GM is reviewing this move."}
                    </p>
                  )}
                </MoveSummary>
              </div>
            )}
            {!!view.leadMoves?.length && (
              <div data-options tabIndex={-1}>
                <small className="eyebrow">
                  Moves available to {party?.leadName}
                </small>
                <p>
                  Discuss these options or take the lead to propose one
                  yourself.
                </p>
                {view.leadMoves.map((a) => (
                  <div key={a.id} className="move-notes">
                    <MoveSummary
                      label={a.label}
                      glyph={a.glyph}
                      image={a.beforeImage}
                      check={a.check}
                    >
                      {a.hint && <p>{a.hint}</p>}
                    </MoveSummary>
                  </div>
                ))}
              </div>
            )}
            {view.actions.map((a) => (
              <button
                data-propose
                key={a.id}
                className="choice"
                onClick={() => act({ type: "propose", action: a.id })}
              >
                <span>
                  <ActionGlyph glyph={a.glyph} /> Propose · {a.label}
                  {a.beforeImage && (
                    <AdventureImage
                      asset={a.beforeImage}
                      alt=""
                      className="action-art"
                    />
                  )}
                  {a.hint && <span className="action-hint">{a.hint}</span>}
                  {a.check && <span className="action-check">{a.check}</span>}
                </span>
              </button>
            ))}
            {rehearsingGuest &&
              !pending &&
              !view.actions.length &&
              view.exits.length > 0 && (
                <p>Switch to GM to choose the next scene.</p>
              )}
            {exits.length > 0 && (
              <small className="eyebrow" data-exit tabIndex={-1}>
                {dm
                  ? pending
                    ? "Leave and cancel proposal"
                    : "Next scene"
                  : "GM can advance"}
              </small>
            )}
            {exits.map((e) =>
              dm ? (
                <button
                  className="block"
                  key={e.index}
                  onClick={() => act({ type: "advance", exit: e.index })}
                >
                  <RouteGlyph /> {e.label} →
                </button>
              ) : (
                <p key={e.index}>
                  <RouteGlyph /> {e.label}
                </p>
              ),
            )}
          </>
        )}
      </div>
      {!sidebar && <FieldGuide act={act} view={view} atlas={atlas} />}
    </div>
  );
}
