"use client";
import { ConfirmDialog } from "./dialog";
import { ReturnCode } from "./return-code";
import { ImageSource } from "./adventure-image";
import { Field } from "./field";
import { TabControl, TabPanel } from "./tab-control";
import { IconButton } from "./icon-button";
import { PauseIcon } from "@phosphor-icons/react/dist/csr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { browserSupabase } from "../contracts/origin";
import { FieldGuide } from "./field-guide";
import { PlayerSidebar } from "./player-sidebar";
import { Invitation, Lobby, type Setup } from "./lobby";
import { changed, follow } from "../client/follow";
import {
  useId,
  useCallback,
  useState,
  useRef,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
} from "react";
import { createClient } from "@supabase/supabase-js";
import type { FogIntent } from "../contracts/fog";
import type { Admission, RoomView } from "../contracts/room";
import { Scene, type Intent } from "./table";

function connect() {
  return createClient(
    browserSupabase(),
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
  ref,
  catalog,
  prepare,
  practice = false,
  solo,
}: {
  ref?: React.Ref<{ leave: (action: () => void) => void }>;
  prepare?: (token: string) => Promise<string>;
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
  const [busy, setBusy] = useState(false);
  const group = useId();
  const [invalid, setInvalid] = useState<"join" | "recover">();
  const code = useRef<HTMLInputElement>(null);
  const previous = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!busy && invalid)
      (invalid === "join" ? code : previous).current?.focus();
  }, [busy, invalid]);
  const [view, setView] = useState<RoomView>();
  const [codes, setCodes] = useState<{ secret: string; copied?: boolean }>();
  // The server can't show a return code again, so hold the exit until it is saved.
  const unsaved = !!codes && !codes.copied;
  const [leaving, setLeaving] = useState<{ action: () => void }>();
  function leave(action: () => void) {
    if (unsaved) setLeaving({ action });
    else action();
  }
  useImperativeHandle(
    ref,
    () => ({
      leave(action) {
        if (unsaved) setLeaving({ action });
        else action();
      },
    }),
    [unsaved],
  );
  useEffect(() => {
    if (!unsaved) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  // Serialize writes without dimming the table or stealing map focus during a move.
  const moving = useRef(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState<RequestInfo>();
  const [status, setStatus] = useState("Connecting");
  const readCurrent = useEffectEvent(() => view);
  const roomId = view?.roomId;
  const loadImage = useCallback(
    async (asset: string) =>
      fetch("/api/v1/rooms/" + roomId + "/images/" + asset, {
        headers: { Authorization: "Bearer " + (await identity()) },
        cache: "no-store",
      }),
    [roomId],
  );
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
          "Access unavailable. The room may have been deleted or your seat moved to another browser.",
        );
      },
    });
  }, [roomId, epoch, practice]);
  async function send(request: RequestInfo, movement = false) {
    if (moving.current) return;
    moving.current = movement;
    if (!movement) {
      setBusy(true);
      setInvalid(undefined);
      setError("");
      setRetry(undefined);
    }
    let pending = request;
    try {
      const token = practice ? null : await identity();
      if (
        prepare &&
        token &&
        request.path === "rooms" &&
        (request.body as Admission).type === "rooms" &&
        (request.body as { campaign: string }).campaign === "private"
      ) {
        request = {
          ...request,
          body: {
            ...(request.body as Admission),
            campaign: await prepare(token),
          },
        };
        pending = request;
      }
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
            if (path === "join" || path === "recover") setInvalid(path);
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
      moving.current = false;
      if (!movement) setBusy(false);
    }
  }
  function enter(body: Admission) {
    void send({ path: body.type, key: crypto.randomUUID(), body });
  }
  function act(
    intent: Intent | FogIntent | Setup | { type: "start" | "pause" | "resume" },
  ) {
    if (!view) return;
    void send(
      {
        path: "rooms/" + view.roomId + "/commands",
        body: {
          ...intent,
          observedSeq: view.observedSeq,
          commandId: crypto.randomUUID(),
          sceneVisit: ["start", "pause", "resume", "setRegion"].includes(
            intent.type,
          )
            ? undefined
            : view.scene?.sceneVisit,
        },
      },
      intent.type === "moveMapPiece",
    );
  }
  const player = view?.role === "guest" && !!(view.lobby || view.scene?.party);
  const sidebar = player || view?.role === "dm";
  const recovery = codes && (
    <ReturnCode
      secret={codes.secret}
      copied={!!codes.copied}
      onCopied={() => setCodes({ ...codes, copied: true })}
      dismiss={() => setCodes(undefined)}
    />
  );
  const character = player && (
    <PlayerSidebar
      offline={status === "Offline"}
      view={view}
      edit={() => act({ type: "edit" })}
    >
      {recovery}
    </PlayerSidebar>
  );
  const controls = view?.role === "dm" &&
    (recovery || view.phase === "active" || view.phase === "paused") && (
      <aside className="character-card" aria-label="Game master controls">
        <div className="flex items-center justify-between gap-2">
          <small className="eyebrow">Game master</small>
          {view.phase === "active" && (
            <IconButton
              label="Pause game"
              hint="Pause play for everyone and keep the current turn."
              disabled={status === "Offline"}
              onClick={() => act({ type: "pause" })}
            >
              <PauseIcon aria-hidden="true" weight="fill" size={22} />
            </IconButton>
          )}
          {view.phase === "paused" && (
            <IconButton
              label="Resume game"
              hint="Let everyone continue from the saved turn."
              disabled={status === "Offline"}
              onClick={() => act({ type: "resume" })}
            >
              <PlayIcon aria-hidden="true" weight="fill" size={22} />
            </IconButton>
          )}
        </div>
        {recovery}
      </aside>
    );
  const guide = view?.phase !== "paused" && view?.scene;
  // During play these follow the story, so narrow screens open on the scene.
  const panels = view && sidebar && (
    <div className="room-sidebar">
      {!player && view.phase === "lobby" && shared && (
        <Invitation invite={shared} />
      )}
      {guide ? (
        <FieldGuide
          act={act}
          view={guide}
          atlas={
            view.atlas
              ? {
                  map: view.atlas,
                  source: view.roomId + "/" + view.role,
                  load: async (signal) =>
                    fetch("/api/v1/rooms/" + view.roomId + "/atlas", {
                      headers: {
                        Authorization: "Bearer " + (await identity()),
                      },
                      cache: "no-store",
                      signal,
                    }),
                  change:
                    view.role === "dm" && view.phase === "active"
                      ? act
                      : undefined,
                }
              : undefined
          }
        >
          {player ? character : controls}
        </FieldGuide>
      ) : player ? (
        character
      ) : (
        controls
      )}
    </div>
  );
  return (
    <ImageSource value={roomId && !practice ? loadImage : null}>
      <section aria-busy={busy}>
        {error && !invalid && <p role="alert">{error}</p>}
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
              <TabControl
                group={group}
                label="Campaign"
                tabs={tabs}
                tab={tab}
                onSelect={(name) => {
                  selectTab(name);
                  setInvalid(undefined);
                  if (previous.current) previous.current.value = "";
                  setError("");
                }}
              />
              <TabPanel group={group} name="Host" hidden={tab !== "Host"}>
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
              </TabPanel>
              <TabPanel group={group} name="Join" hidden={tab !== "Join"}>
                <p id={group + "-help"}>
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
                  }}
                >
                  <Field
                    label="Campaign code"
                    aria-describedby={group + "-help"}
                    ref={code}
                    error={invalid === "join" ? error : undefined}
                    onChange={() => {
                      if (invalid) {
                        setInvalid(undefined);
                        setError("");
                      }
                    }}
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
                  <button className="choice">Join campaign</button>
                </form>
                {invitation && (
                  <button
                    onClick={() => {
                      setInvitation("");
                      selectTab("Host");
                      setInvalid(undefined);
                      setError("");
                    }}
                  >
                    Cancel invitation
                  </button>
                )}
              </TabPanel>
              <TabPanel group={group} name="Resume" hidden={tab !== "Resume"}>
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
                <details
                  className="mt-3"
                  onToggle={(e) => {
                    if (!e.currentTarget.open && previous.current) {
                      previous.current.value = "";
                      if (invalid === "recover") {
                        setInvalid(undefined);
                        setError("");
                      }
                    }
                  }}
                >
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
                    }}
                  >
                    <Field
                      label="Private return code"
                      ref={previous}
                      error={invalid === "recover" ? error : undefined}
                      onChange={() => {
                        if (invalid) {
                          setInvalid(undefined);
                          setError("");
                        }
                      }}
                      type="password"
                      name="previous"
                      required
                      autoComplete="off"
                      pattern="[a-f0-9]{48}"
                    />
                    <button>Reclaim seat</button>
                  </form>
                </details>
              </TabPanel>
            </>
          ) : (
            <>
              {!guide && panels}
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
              {guide && panels}
              <footer className="flex items-center justify-between gap-3">
                <button
                  onClick={() =>
                    leave(() => {
                      setCodes(undefined);
                      setView(undefined);
                    })
                  }
                >
                  Back to rooms
                </button>
                <IconButton
                  data-connection={status}
                  label="Refresh room"
                  hint="Check for the latest changes from the table."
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
                </IconButton>
              </footer>
            </>
          )}
        </fieldset>
        {leaving && codes && (
          <ConfirmDialog
            title="Leave without your return code?"
            confirm="Leave anyway"
            danger
            cancel="Stay"
            onCancel={() => setLeaving(undefined)}
            onConfirm={() => {
              setLeaving(undefined);
              setCodes(undefined);
              leaving.action();
            }}
          >
            You can still resume in this browser. Without the code you can’t
            return on another device, and it won’t be shown again.
          </ConfirmDialog>
        )}
      </section>
      {!view && !codes && !invitation && solo}
    </ImageSource>
  );
}
