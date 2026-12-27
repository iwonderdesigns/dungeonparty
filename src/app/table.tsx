"use client";
import { useState, useRef, useEffect, useId } from "react";
import { SceneMap } from "./scene-map";
import { RollDialogs } from "./roll-dialog";
import { TabControl, TabPanel } from "./tab-control";
import { RollRequest } from "./roll-request";
import { ConfirmDialog } from "./dialog";
import { MoveSummary } from "./move-summary";
import { RouteGlyph } from "./action-glyph";
import { AdventureImage } from "./adventure-image";
import Image from "next/image";
import { DmGuide } from "./dm-guide";
import { RichText } from "./rich-text";
import { PlayersPanel } from "./players-panel";
import { showsTurnPanel, TurnPanel } from "./turn-panel";
import type { AtlasView, FogIntent } from "../contracts/fog";
import type { LiveMap } from "./live-atlas";
import { useDetailDialog } from "./detail-dialog";
import { explorationMap, FieldGuide } from "./field-guide";
import type { View, Command } from "../contracts/game";
export type Intent<T = Exclude<Command, { type: "reset" }>> = T extends Command
  ? Omit<T, "sceneVisit" | "observedSeq" | "commandId">
  : never;
const views = ["Player view", "GM view"] as const;
// Point to the GM view while a proposal waits there.
const proposalMarker = (view: View, tab: (typeof views)[number]) =>
  view.pending && !view.terminal && tab !== "GM view"
    ? { tab: "GM view" as const, reason: "Proposal waiting" }
    : undefined;
const selectedView = '.role-bar [aria-selected="true"]';
export default function Table({
  transport,
  catalog,
  leave,
}: {
  leave?: () => void;
  transport?: (body: unknown) => Promise<Response>;
  catalog: { id: string; title: string; party: boolean }[];
}) {
  const group = useId();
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
  async function send(body: unknown, movement = false, stayOnTabs = false) {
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
      const { command } = body as { command?: Intent };
      if (!movement && !data.simulation) {
        if (stayOnTabs) returnFocus.current = selectedView;
        else if (next.rollRequest?.mine) returnFocus.current = "[data-roll]";
        else if (command?.type === "requestRoll")
          returnFocus.current = selectedView;
        else if (next.pending)
          returnFocus.current =
            next.role === "dm" ? "[data-confirm]" : selectedView;
        else if (next.party?.combat)
          returnFocus.current = next.party.combat.choices.length
            ? "[data-battle]"
            : selectedView;
        else if (next.sceneVisit !== view?.sceneVisit || next.terminal)
          returnFocus.current = "h1";
        else if (command?.type === "dismiss")
          returnFocus.current = "[data-party]";
        else if (
          command?.type === "recruit" &&
          next.party?.canAdd &&
          (!next.party.ready || view?.party?.ready)
        )
          returnFocus.current = `[data-recruit="${command.kind}"]`;
        else if (next.party && !next.party.ready && next.role === "guest")
          returnFocus.current = "[data-recruit]";
        else if (next.role === "guest")
          returnFocus.current = next.actions.length
            ? "[data-propose]"
            : selectedView;
        else
          returnFocus.current = next.exits.length
            ? "[data-exit]"
            : selectedView;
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
              Propose a move as a player, then open GM view to decide what
              happens. Reloading leaves the rehearsal.
            </p>
            {transport && (
              <p>
                Draft rehearsal skips routes without a destination. Unfinished
                scenes may have no way forward. Use Check readiness before
                hosting.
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
              <TabControl
                group={group}
                label="View"
                tabs={views}
                tab={dm ? "GM view" : "Player view"}
                marker={proposalMarker(view, dm ? "GM view" : "Player view")}
                onSelect={(name, byPointer) => {
                  const switchTo = name === "GM view" ? "dm" : "guest";
                  if (switchTo !== view.role)
                    void send({ switchTo }, false, !byPointer);
                }}
              />
              <small className="eyebrow">
                Turn {Number(view.observedSeq) + 1}
              </small>
            </div>
            <TabPanel group={group} name={dm ? "GM view" : "Player view"}>
              <Scene
                view={view}
                act={act}
                rehearsal
                openGm={() => send({ switchTo: "dm" })}
                atlas={
                  atlas && transport
                    ? {
                        map: atlas,
                        source: catalog[0].id + "/" + view.role,
                        load: () =>
                          transport({
                            atlas: view.role,
                            version: atlas.version,
                          }),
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
            </TabPanel>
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
  mapDialog,
  atlas,
  rehearsal = false,
  openGm,
  sidebar = false,
  view,
  act,
}: {
  atlas?: LiveMap;
  rehearsal?: boolean;
  // Rehearsals only, where one person plays both sides.
  openGm?: () => void;
  sidebar?: boolean;
  mapDialog?: ReturnType<typeof useDetailDialog>;
  view: View;
  act: (intent: Intent) => void;
}) {
  const group = useId();
  const [tab, setTab] = useState<(typeof views)[number]>("GM view");
  const localDialog = useDetailDialog("Scene map");
  const sceneMap = mapDialog ?? localDialog;
  const dm = view.role === "dm";
  // Solo play switches roles on the server. A room's GM has one role, so the
  // public side of the scene sits in a tab beside their private controls.
  const hostedGm = dm && !rehearsal;
  const pending = view.pending;
  const party = view.party;
  const shared = party?.seat !== undefined;
  const turn = showsTurnPanel(view);
  const heading = (
    <>
      <small className="eyebrow">{view.title}</small>
      <h1 className="scene-title" tabIndex={-1}>
        {view.location}
      </h1>
    </>
  );
  const explore = explorationMap(view);
  const controls = (
    <>
      <div
        className={explore ? "scene-intro" : undefined}
        aria-live={shared ? undefined : "polite"}
      >
        {!dm && <Story view={view} />}
        {dm && (
          <DmGuide
            key={view.sceneVisit}
            view={view}
            confirm={(proposalId) => act({ type: "confirm", proposalId })}
          />
        )}
      </div>
      {turn && (
        <TurnPanel view={view} act={act} rehearsal={rehearsal} openGm={openGm}>
          <RollRequest view={view} act={act} />
          {!view.rollRequest?.mine && (
            <>
              <Battle view={view} act={act} />
              <ProposedMove view={view} />
            </>
          )}
        </TurnPanel>
      )}
      {explore && (
        <div
          className="scene-explorer"
          tabIndex={-1}
          role="region"
          aria-label="Explore the scene"
        >
          <h2>Explore the scene</h2>
          <p>
            {explore.pieces.some((piece) => piece.mine)
              ? "Choose an empty square to move your hero. Stand beside an object to inspect it."
              : "Select an object on the map to inspect it."}
          </p>
          <SceneMap
            key={view.sceneVisit}
            map={explore}
            player
            act={act}
            onExpand={sceneMap.showFrom}
          />
        </div>
      )}
      {dm && <RollRequest view={view} act={act} />}
      {!dm && !view.terminal && !(rehearsal && pending) && (
        <PlayersPanel view={view} act={act} sidebar={sidebar} />
      )}
      {dm && party && !party.ready && !view.terminal && (
        <p>Open Player view to add heroes.</p>
      )}
      <div aria-live={shared ? undefined : "polite"}>
        {dm && <Battle view={view} act={act} />}
        {view.terminal ? (
          <strong>
            {shared ? "Adventure complete" : "Rehearsal complete"}
          </strong>
        ) : (
          <>
            {dm && view.exits.length > 0 && (
              <small className="eyebrow" data-exit tabIndex={-1}>
                {pending ? "Leave and cancel proposal" : "Next scene"}
              </small>
            )}
            {dm &&
              view.exits.map((e) => (
                <button
                  className="block"
                  key={e.index}
                  onClick={() => act({ type: "advance", exit: e.index })}
                >
                  <RouteGlyph /> {e.label} →
                </button>
              ))}
          </>
        )}
      </div>
    </>
  );
  return (
    <div data-table>
      <RollDialogs history={view.history} observedSeq={view.observedSeq} />
      <div className="jump-links">
        {turn && <JumpLink to="[data-turn]">Next step ↓</JumpLink>}
        <JumpLink to=".reference-tools">
          {turn ? "Maps and items ↓" : "Goal, maps and items ↓"}
        </JumpLink>
      </div>
      {!hostedGm && heading}
      {hostedGm ? (
        <>
          <div aria-live="polite">{heading}</div>
          <div className="role-bar">
            <TabControl
              group={group}
              label="View"
              tabs={views}
              tab={tab}
              onSelect={setTab}
              marker={proposalMarker(view, tab)}
            />
          </div>
          <TabPanel group={group} name="GM view" hidden={tab !== "GM view"}>
            {controls}
          </TabPanel>
          <TabPanel
            group={group}
            name="Player view"
            hidden={tab !== "Player view"}
          >
            {tab === "Player view" && <PlayerPreview view={view} />}
          </TabPanel>
        </>
      ) : (
        controls
      )}
      {!sidebar && (
        <FieldGuide mapDialog={sceneMap} act={act} view={view} atlas={atlas} />
      )}
    </div>
  );
}

// Narrow screens only. The turn panel and reference tools follow the story.
function JumpLink({ to, children }: { to: string; children: string }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        const target = event.currentTarget
          .closest("section")
          ?.querySelector<HTMLElement>(to);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "start" });
      }}
    >
      {children}
    </button>
  );
}

function Story({ view }: { view: View }) {
  const { party } = view;
  const latest = view.history.at(-1);
  return (
    <>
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
    </>
  );
}

function Battle({
  view,
  act,
}: {
  view: View;
  // Omit to show the battle without its choices.
  act?: (intent: Intent) => void;
}) {
  const { party } = view;
  const dm = view.role === "dm";
  const latest = view.history.at(-1);
  return (
    <>
      {party && !view.terminal && (party.combat || party.challenge) && (
        <div className="mb-6 border-y border-(--panel-edge) py-4 empty:hidden">
          {party.challenge &&
            // Players read the last result just above. GM view leaves it out.
            ((dm && act) ||
              !(party.log && latest?.result.endsWith(party.challenge))) && (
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
              {act && dm && !party.combat.choices.length && (
                <p>
                  {party.seat === undefined
                    ? "Open Player view to play this hero."
                    : "Waiting for the current turn."}
                </p>
              )}
              {act &&
                party.combat.choices.map((o) => (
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
        </div>
      )}
    </>
  );
}

function ProposedMove({ view }: { view: View }) {
  const { pending } = view;
  if (!pending) return null;
  return (
    <div tabIndex={-1} data-pending className="move-notes">
      <MoveSummary
        prefix="Awaiting confirmation · "
        label={pending.label}
        glyph={pending.glyph}
        image={pending.beforeImage}
        check={pending.check}
      >
        {pending.hint && <p>{pending.hint}</p>}
        {view.role === "dm" && <p>Open GM view to confirm this move.</p>}
      </MoveSummary>
    </div>
  );
}

// What the table can see, for the GM of a room. Players make the choices.
function PlayerPreview({ view }: { view: View }) {
  return (
    <>
      <Story view={view} />
      <Battle view={view} />
      {!view.terminal && <ProposedMove view={view} />}
      {view.terminal && <strong>Adventure complete</strong>}
    </>
  );
}
