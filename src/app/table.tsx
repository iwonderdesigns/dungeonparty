"use client";
import { useState, useRef, useEffect, useId } from "react";
import { RollDialogs } from "./roll-dialog";
import { TabControl, TabPanel } from "./tab-control";
import { RollRequest } from "./roll-request";
import { ConfirmDialog } from "./dialog";
import { RouteGlyph } from "./action-glyph";
import { DmGuide } from "./dm-guide";
import { IconButton } from "./icon-button";
import { SignOutIcon } from "@phosphor-icons/react/dist/csr/SignOut";
import { PlayerScreen, playsGame, usePlayerScreen } from "./player-screen";
import { Outcome, Story } from "./story";
import { PlayersPanel } from "./players-panel";
import { ProposedMove } from "./turn-panel";
import type { AtlasView, FogIntent } from "../contracts/fog";
import type { LiveMap } from "./live-atlas";
import { FieldGuide, useInspections } from "./field-guide";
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
  const playing = !!view && playsGame(view);
  const exit = leave && (() => (view ? setLeaving(true) : leave()));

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
                tools={exit && <LeaveButton onClick={exit} />}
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
      {exit && !playing && (
        <footer>
          <button onClick={exit}>Back to rooms</button>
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

/** Leaves from the game screen, where the page footer has no room. */
export function LeaveButton({ onClick }: { onClick: () => void }) {
  return (
    <IconButton label="Back to rooms" onClick={onClick}>
      <SignOutIcon aria-hidden="true" size={22} />
    </IconButton>
  );
}

export function Scene({
  atlas,
  rehearsal = false,
  openGm,
  sidebar = false,
  offline,
  recovery,
  tools,
  view,
  act,
}: {
  atlas?: LiveMap;
  rehearsal?: boolean;
  // Rehearsals only, where one person plays both sides.
  openGm?: () => void;
  // The page around the scene shows the GM's reference tools.
  sidebar?: boolean;
  // For the player's game screen, which fills the page.
  offline?: boolean;
  recovery?: React.ReactNode;
  tools?: React.ReactNode;
  view: View;
  act: (intent: Intent) => void;
}) {
  const group = useId();
  const [tab, setTab] = useState<(typeof views)[number]>("GM view");
  const screen = usePlayerScreen(view);
  const inspections = useInspections(view);
  const dm = view.role === "dm";
  // Solo play switches roles on the server. A room's GM has one role, so the
  // public side of the scene sits in a tab beside their private controls.
  const hostedGm = dm && !rehearsal;
  const pending = view.pending;
  const party = view.party;
  const shared = party?.seat !== undefined;
  const rolls = (
    <RollDialogs history={view.history} observedSeq={view.observedSeq} />
  );
  if (playsGame(view))
    return (
      <div data-table>
        {rolls}
        <PlayerScreen
          view={view}
          act={act}
          atlas={atlas}
          screen={screen}
          inspections={inspections}
          rehearsal={rehearsal}
          offline={offline}
          openGm={openGm}
          recovery={recovery}
          tools={tools}
        />
      </div>
    );
  const heading = (
    <>
      <small className="eyebrow">{view.title}</small>
      <h1 className="scene-title" tabIndex={-1}>
        {view.location}
      </h1>
    </>
  );
  // Before play starts, players see the story and choose their heroes.
  if (!dm)
    return (
      <div data-table>
        {rolls}
        {heading}
        <Story view={view} />
        <PlayersPanel view={view} act={act} />
      </div>
    );
  const controls = (
    <>
      <div aria-live={shared ? undefined : "polite"}>
        <DmGuide
          key={view.sceneVisit}
          view={view}
          confirm={(proposalId) => act({ type: "confirm", proposalId })}
        />
      </div>
      <RollRequest view={view} act={act} />
      {party && !party.ready && !view.terminal && (
        <p>Open Player view to add heroes.</p>
      )}
      <div aria-live={shared ? undefined : "polite"}>
        <Battle view={view} act={act} />
        {view.terminal ? (
          <strong>
            {shared ? "Adventure complete" : "Rehearsal complete"}
          </strong>
        ) : (
          <>
            {view.exits.length > 0 && (
              <small className="eyebrow" data-exit tabIndex={-1}>
                {pending ? "Leave and cancel proposal" : "Next scene"}
              </small>
            )}
            {view.exits.map((e) => (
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
      {rolls}
      <div className="jump-links">
        <JumpLink to=".reference-tools">Goal, maps and items ↓</JumpLink>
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
        <FieldGuide
          act={act}
          view={view}
          atlas={atlas}
          inspections={inspections}
        />
      )}
    </div>
  );
}

// Narrow screens only. The reference tools follow the scene.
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

// What the table can see, for the GM of a room. Players make the choices.
function PlayerPreview({ view }: { view: View }) {
  return (
    <>
      <Story view={view} />
      <Outcome view={view} />
      <Battle view={view} />
      {!view.terminal && <ProposedMove view={view} />}
      {view.terminal && <strong>Adventure complete</strong>}
    </>
  );
}
