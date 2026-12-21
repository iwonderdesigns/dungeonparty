"use client";
import { FieldGuide } from "./field-guide";
import { PlayerSidebar } from "./player-sidebar";
import { Invitation, Lobby, type Setup } from "./lobby";
import { changed, follow } from "../client/follow";
import { useState, useEffect, useEffectEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Admission, RoomView } from "../contracts/room";
import { Scene, type Intent } from "./table";

function connect() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { detectSessionInUrl: false } },
  );
}
let browser: ReturnType<typeof connect> | undefined;
async function identity() {
  const { auth } = (browser ??= connect());
  const { data, error } = await auth.getSession();
  if (error) throw error;
  const session = data.session ?? (await auth.signInAnonymously()).data.session;
  if (!session) throw Error();
  return session.access_token;
}
function campaignCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (byte) => alphabet[byte % alphabet.length],
  ).join("");
}
function randomCode(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
type RequestInfo = { path: string; body?: unknown; key?: string };
const tabs = ["Host", "Join", "Resume"] as const;
const last = "dungeon.lastRoom";
export default function Rooms({
  catalog,
  practice = false,
  solo,
}: {
  practice?: boolean;
  solo?: React.ReactNode;
  catalog: { title: string; id: string; minimum: number }[];
}) {
  const [tab, selectTab] = useState<(typeof tabs)[number]>("Host");
  const [invitation, setInvitation] = useState("");
  const [shared, share] = useState("");
  useEffect(() => {
    const match = location.hash.match(/^#join=([A-Za-z0-9]{4}|[a-f0-9]{16})$/);
    if (match) {
      history.replaceState(null, "", location.pathname);
      queueMicrotask(() => {
        setInvitation(match[1]);
        selectTab("Join");
      });
    }
  }, []);
  const [view, setView] = useState<RoomView>();
  const [codes, setCodes] = useState<{ secret: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<RequestInfo>();
  const [status, setStatus] = useState("Connecting");
  const readCurrent = useEffectEvent(() => view);
  const roomId = view?.roomId;
  const epoch = view?.epoch;
  useEffect(() => {
    const initial = readCurrent();
    if (!initial || (!practice && !browser) || !roomId || !epoch) return;
    return follow(practice ? null : browser!, initial, {
      status: setStatus,
      snapshot(next) {
        setView((old) =>
          old?.roomId === next.roomId && changed(old, next) ? next : old,
        );
      },
      denied() {
        setView(undefined);
        setRetry(undefined);
        setCodes(undefined);
        setError(
          "Access unavailable. Use a private return code in a fresh browser profile.",
        );
      },
    });
  }, [roomId, epoch, practice]);
  async function send(request: RequestInfo) {
    setBusy(true);
    setError("");
    setRetry(undefined);
    let pending = request;
    try {
      const token = practice ? null : await identity();
      if (practice && request.key) {
        const session = await fetch("/api/practice/session", {
          method: "POST",
          headers: { "x-practice": "1" },
        });
        if (!session.ok) throw Error();
      }
      async function call(
        { path, body, key }: RequestInfo,
        attempt = 0,
      ): Promise<unknown> {
        const response = await fetch(
          (practice ? "/api/practice/" : "/api/v1/") + path,
          {
            method: body ? "POST" : "GET",
            cache: "no-store",
            headers: {
              ...(token
                ? { Authorization: "Bearer " + token }
                : { "x-practice": "1" }),
              "Content-Type": "application/json",
              ...(key ? { "Idempotency-Key": key } : {}),
            },
            body: JSON.stringify(body),
          },
        );
        if (response.status === 422 && path === "rooms" && key) {
          if (attempt >= 4) throw Error();
          pending = {
            path,
            key,
            body: { ...(body as Admission), invite: campaignCode() },
          };
          return call(pending, attempt + 1);
        }
        if (response.status >= 500) throw Error();
        if (!response.ok) {
          if (response.status === 409 && view) {
            setError("The room changed. Refresh before choosing again.");
            setRetry({ path: "rooms/" + view.roomId + "/view" });
          } else if (response.status === 429) {
            setError("Too many attempts. Retry in one minute.");
            setRetry(pending);
          } else {
            setView(undefined);
            setCodes(undefined);
            setError(
              "Access unavailable. Check your invitation or use a private return code in a fresh browser profile.",
            );
          }
          return;
        }
        return response.json();
      }
      if (request.body) {
        const receipt = (await call(request)) as
          { roomId?: string } | undefined;
        if (!receipt) return;
        const roomId = receipt.roomId ?? view!.roomId;
        const data = pending.body as Admission;
        pending = { path: "rooms/" + roomId + "/view" };
        if (request.key) {
          setCodes({
            secret: data.secret,
          });
          localStorage.setItem(last, roomId);
          if (data.type === "rooms")
            sessionStorage.setItem("invite." + roomId, data.invite);
          setInvitation("");
        }
      }
      const result = (await call(pending)) as RoomView | undefined;
      if (result)
        share(
          result.role === "dm" && result.phase === "lobby"
            ? (sessionStorage.getItem("invite." + result.roomId) ?? "")
            : "",
        );
      if (result)
        setView((old) =>
          old?.roomId === result.roomId && !changed(old!, result)
            ? old
            : result,
        );
    } catch {
      setError("Connection interrupted. Retry to check the result.");
      setRetry(pending);
    } finally {
      setBusy(false);
    }
  }
  function enter(body: Admission) {
    void send({ path: body.type, key: crypto.randomUUID(), body });
  }
  function act(
    intent: Intent | Setup | { type: "start" | "pause" | "resume" },
  ) {
    if (!view) return;
    void send({
      path: "rooms/" + view.roomId + "/commands",
      body: {
        ...intent,
        observedSeq: view.observedSeq,
        commandId: crypto.randomUUID(),
        sceneVisit: ["start", "pause", "resume"].includes(intent.type)
          ? undefined
          : view.scene?.sceneVisit,
      },
    });
  }
  const player = view?.role === "guest" && !!(view.lobby || view.scene?.party);
  const sidebar = player || view?.role === "dm";
  const recovery = codes && (
    <details className="my-3">
      <summary className="cursor-pointer">Save private return code</summary>
      <aside>
        <p>
          Keep this private. It lets you reclaim your seat on another device.
          Save it before leaving or reloading.
        </p>
        <code className="break-all" data-testid="secret">
          {codes.secret}
        </code>
        <button className="block" onClick={() => setCodes(undefined)}>
          I saved my code
        </button>
      </aside>
    </details>
  );
  return (
    <>
      <section aria-busy={busy}>
        <small>Local multiplayer · Practice</small>
        {error && <p role="alert">{error}</p>}
        {retry && (
          <button disabled={busy} onClick={() => send(retry)}>
            {retry.body ? "Retry" : "Refresh"}
          </button>
        )}
        {!sidebar && recovery}
        <fieldset disabled={busy || !!retry}>
          {!view ? (
            <>
              <h1>
                {tab === "Join" && invitation
                  ? "You’re invited"
                  : "Gather your party"}
              </h1>
              <div role="tablist" aria-label="Campaign" className="room-tabs">
                {tabs.map((name, i) => (
                  <button
                    type="button"
                    role="tab"
                    key={name}
                    id={"tab-" + name}
                    aria-controls={"panel-" + name}
                    aria-selected={tab === name}
                    tabIndex={tab === name ? 0 : -1}
                    onClick={() => {
                      selectTab(name);
                      setError("");
                    }}
                    onKeyDown={(event) => {
                      const targets: Partial<Record<string, number>> = {
                        ArrowRight: (i + 1) % tabs.length,
                        ArrowLeft: (i + tabs.length - 1) % tabs.length,
                        Home: 0,
                        End: tabs.length - 1,
                      };
                      const next = targets[event.key];
                      if (typeof next !== "number") return;
                      event.preventDefault();
                      const button = document.getElementById(
                        "tab-" + tabs[next],
                      );
                      button?.focus();
                      button?.click();
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id="panel-Host"
                aria-labelledby="tab-Host"
                hidden={tab !== "Host"}
              >
                <p>
                  Choose an adventure, then invite your players. Each player
                  needs a separate device or browser profile. No signup
                  required.
                </p>
                {catalog.map((c) => (
                  <button
                    className="choice"
                    key={c.id}
                    onClick={() =>
                      enter({
                        type: "rooms",
                        campaign: c.id,
                        invite: campaignCode(),
                        secret: randomCode(24),
                      })
                    }
                  >
                    <span>
                      Host · {c.title}
                      <span className="block text-sm font-normal">
                        {c.minimum === 6 ? "6" : c.minimum + "–6"} guests and
                        one game master
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id="panel-Join"
                aria-labelledby="tab-Join"
                hidden={tab !== "Join"}
              >
                <p>
                  {invitation
                    ? "Your campaign code is filled in. Join when you’re ready."
                    : "Enter the four-character code from your game master."}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = String(
                      new FormData(e.currentTarget).get("code"),
                    ).trim();
                    enter({
                      type: "join",
                      invite: code,
                      secret: randomCode(24),
                    });
                    e.currentTarget.reset();
                  }}
                >
                  <label>
                    Campaign code
                    <input
                      className="block w-full border p-3"
                      key={invitation}
                      defaultValue={invitation}
                      name="code"
                      type="text"
                      placeholder="K7QM"
                      spellCheck={false}
                      autoCapitalize="characters"
                      autoComplete="off"
                      required
                      pattern="[a-zA-Z0-9]{4}|[a-f0-9]{16}"
                      maxLength={16}
                      title="Enter the four letters or numbers from your DM"
                    />
                  </label>
                  <button className="choice">Join campaign</button>
                </form>
                {invitation && (
                  <button
                    onClick={() => {
                      setInvitation("");
                      selectTab("Host");
                      setError("");
                    }}
                  >
                    Cancel invitation
                  </button>
                )}
              </div>
              <div
                role="tabpanel"
                id="panel-Resume"
                aria-labelledby="tab-Resume"
                hidden={tab !== "Resume"}
              >
                <p>
                  Return to your last room on this device or use your private
                  return code on a new device.
                </p>
                <button
                  className="choice"
                  onClick={() => {
                    const id = localStorage.getItem(last);
                    if (id && /^[\da-f-]{36}$/.test(id))
                      void send({ path: "rooms/" + id + "/view" });
                    else setError("No previous room in this browser.");
                  }}
                >
                  Resume last room
                </button>
                <details className="mt-3">
                  <summary className="cursor-pointer">
                    Use a private return code
                  </summary>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      enter({
                        type: "recover",
                        previous: String(
                          new FormData(event.currentTarget).get("previous"),
                        ),
                        secret: randomCode(24),
                      });
                      event.currentTarget.reset();
                    }}
                  >
                    <label>
                      Private return code
                      <input
                        className="block w-full border p-3"
                        type="password"
                        name="previous"
                        required
                        autoComplete="off"
                        pattern="[a-f0-9]{48}"
                      />
                    </label>
                    <button>Reclaim seat</button>
                  </form>
                </details>
              </div>
            </>
          ) : (
            <>
              {sidebar && (
                <div className="room-sidebar">
                  {player ? (
                    <PlayerSidebar
                      offline={status === "Offline"}
                      view={view}
                      edit={() => act({ type: "edit" })}
                    >
                      {recovery}
                    </PlayerSidebar>
                  ) : (
                    <>
                      {view.phase === "lobby" && shared && (
                        <Invitation invite={shared} />
                      )}
                      {(recovery ||
                        view.phase === "active" ||
                        view.phase === "paused") && (
                        <aside
                          className="character-card"
                          aria-label="Game master controls"
                        >
                          <small>Game master</small>
                          {view.phase === "active" && (
                            <button
                              disabled={status === "Offline"}
                              onClick={() => act({ type: "pause" })}
                            >
                              Pause game
                            </button>
                          )}
                          {view.phase === "paused" && (
                            <button
                              disabled={status === "Offline"}
                              onClick={() => act({ type: "resume" })}
                            >
                              Resume game
                            </button>
                          )}
                          {recovery}
                        </aside>
                      )}
                    </>
                  )}
                  {view.scene && view.phase !== "paused" && (
                    <FieldGuide view={view.scene} />
                  )}
                </div>
              )}
              <div className="flex flex-wrap justify-between items-center">
                <small>
                  {view.role === "dm" ? "Game master" : "Guest"} · {view.guests}{" "}
                  {view.guests === 1 ? "guest" : "guests"} · {status}
                </small>
                <button
                  className="room-icon"
                  type="button"
                  aria-label="Refresh room"
                  title="Refresh room"
                  onClick={() =>
                    send({ path: "rooms/" + view.roomId + "/view" })
                  }
                >
                  <svg
                    aria-hidden="true"
                    width="21"
                    height="21"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 10a8 8 0 1 0-1 6M20 4v6h-6" />
                  </svg>
                </button>
              </div>
              {status === "Offline" && (
                <p role="alert">
                  Connection interrupted. Checking for updates…
                </p>
              )}
              <fieldset disabled={status === "Offline"}>
                {view.phase === "paused" ? (
                  <>
                    <h1>Game paused</h1>
                    <p>All choices are saved. The game master can resume.</p>
                  </>
                ) : view.scene ? (
                  <Scene view={view.scene} act={act} sidebar={sidebar} />
                ) : (
                  <Lobby view={view} act={act} error={error} />
                )}
              </fieldset>
              <footer>
                <button
                  onClick={() => {
                    setCodes(undefined);
                    setView(undefined);
                  }}
                >
                  Back to rooms
                </button>
              </footer>
            </>
          )}
        </fieldset>
      </section>
      {!view && !codes && !invitation && solo}
    </>
  );
}
