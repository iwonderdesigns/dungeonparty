"use client";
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
function randomCode(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
type RequestInfo = { path: string; body?: unknown; key?: string };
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
  const [invitation, setInvitation] = useState("");
  const [shared, share] = useState("");
  useEffect(() => {
    const match = location.hash.match(/^#join=([a-f0-9]{16})$/);
    if (match) {
      history.replaceState(null, "", location.pathname);
      queueMicrotask(() => setInvitation(match[1]));
    }
  }, []);
  const [view, setView] = useState<RoomView>();
  const [codes, setCodes] = useState<{ secret: string; invite?: string }>();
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
      async function call({ path, body, key }: RequestInfo) {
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
        if (response.status >= 500) throw Error();
        if (!response.ok) {
          if (response.status === 409 && view) {
            setError("The room changed. Refresh before choosing again.");
            setRetry({ path: "rooms/" + view.roomId + "/view" });
          } else if (response.status === 429) {
            setError("Too many attempts. Retry in one minute.");
            setRetry(request);
          } else {
            setView(undefined);
            setError(
              "Access unavailable. Check your invitation or use a private return code in a fresh browser profile.",
            );
          }
          return;
        }
        return response.json();
      }
      if (request.body) {
        const receipt = await call(request);
        if (!receipt) return;
        const roomId = receipt.roomId ?? view!.roomId;
        pending = { path: "rooms/" + roomId + "/view" };
        if (request.key) {
          const data = request.body as Admission;
          setCodes({
            secret: data.secret,
            invite: data.type === "rooms" ? data.invite : undefined,
          });
          localStorage.setItem(last, roomId);
          if (data.type === "rooms")
            sessionStorage.setItem("invite." + roomId, data.invite);
          setInvitation("");
        }
      }
      const result = await call(pending);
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
        {codes && (
          <aside>
            <small>
              Private · {codes.invite ? "Game master" : "Player"} return code
            </small>
            <p>
              Save this private return code before closing. Anyone with it can
              take your seat. Keep it off screen shares.
            </p>
            <code className="break-all" data-testid="secret">
              {codes.secret}
            </code>
            <button className="block" onClick={() => setCodes(undefined)}>
              I saved my code
            </button>
          </aside>
        )}
        {!codes && (
          <fieldset disabled={busy || !!retry}>
            {!view ? (
              <>
                <h1>{invitation ? "You’re invited" : "Gather your party"}</h1>
                {!invitation && (
                  <>
                    <small>Host a game</small>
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
                            invite: randomCode(8),
                            secret: randomCode(24),
                          })
                        }
                      >
                        <span>
                          Host · {c.title}
                          <span className="block text-sm font-normal">
                            {c.minimum === 6 ? "6" : c.minimum + "–6"} guests
                            and one game master
                          </span>
                        </span>
                      </button>
                    ))}
                  </>
                )}
                <small>Join a game</small>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = String(
                      new FormData(e.currentTarget).get("code"),
                    ).trim();
                    const secret = randomCode(24);
                    if (code.length === 16)
                      enter({ type: "join", invite: code, secret });
                    else enter({ type: "recover", previous: code, secret });
                    e.currentTarget.reset();
                  }}
                >
                  <label>
                    Invitation or private return code
                    <input
                      className="block w-full border p-3"
                      key={invitation}
                      defaultValue={invitation}
                      name="code"
                      type="password"
                      autoComplete="off"
                      required
                      pattern="[a-f0-9]{16}|[a-f0-9]{48}"
                    />
                  </label>
                  <button>Join or reclaim seat</button>
                </form>
                {invitation && (
                  <button onClick={() => setInvitation("")}>
                    Cancel invitation
                  </button>
                )}
                <footer>
                  <small>Resume a game</small>
                  <button
                    onClick={() => {
                      const id = localStorage.getItem(last);
                      if (id && /^[\da-f-]{36}$/.test(id))
                        void send({ path: "rooms/" + id + "/view" });
                      else setError("No previous room in this browser.");
                    }}
                  >
                    Resume last room
                  </button>
                </footer>
              </>
            ) : (
              <>
                <div className="flex flex-wrap justify-between items-center">
                  <small>
                    {view.role === "dm" ? "Game master" : "Guest"} ·{" "}
                    {view.guests} {view.guests === 1 ? "guest" : "guests"} ·{" "}
                    {status}
                  </small>
                  <button
                    onClick={() =>
                      send({ path: "rooms/" + view.roomId + "/view" })
                    }
                  >
                    Refresh room
                  </button>
                </div>
                {status === "Offline" && (
                  <p role="alert">
                    Connection interrupted. Checking for updates…
                  </p>
                )}
                <fieldset disabled={status === "Offline"}>
                  {view.role === "dm" && view.phase === "active" && (
                    <button onClick={() => act({ type: "pause" })}>
                      Pause game
                    </button>
                  )}
                  {view.phase === "paused" ? (
                    <>
                      <h1>Game paused</h1>
                      <p>All choices are saved. The game master can resume.</p>
                      {view.role === "dm" && (
                        <button onClick={() => act({ type: "resume" })}>
                          Resume game
                        </button>
                      )}
                    </>
                  ) : view.scene ? (
                    <Scene view={view.scene} act={act} />
                  ) : (
                    <>
                      {view.role === "dm" && shared && (
                        <Invitation invite={shared} />
                      )}
                      <Lobby view={view} act={act} />
                    </>
                  )}
                </fieldset>
                <footer>
                  <button onClick={() => setView(undefined)}>
                    Back to rooms
                  </button>
                </footer>
              </>
            )}
          </fieldset>
        )}
      </section>
      {!view && !codes && !invitation && solo}
    </>
  );
}
