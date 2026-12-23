import { tunnelBrowser } from "../contracts/origin";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoomVersion, RoomView } from "../contracts/room";

export function changed(current: RoomVersion, next: RoomVersion) {
  const seq = BigInt(next.observedSeq) - BigInt(current.observedSeq);
  if (seq < 0n || BigInt(next.epoch) < BigInt(current.epoch)) return false;
  return (
    seq > 0n ||
    current.epoch !== next.epoch ||
    (current.phase === "active" && next.phase === "paused")
  );
}

type Events = {
  snapshot: (view: RoomView) => void;
  denied: () => void;
  status: (status: string) => void;
};

// A subscription is a hint. Only a fresh authorized HTTP read can change the UI.
export function follow(
  client: SupabaseClient | null,
  view: RoomView,
  events: Events,
) {
  const path =
    (client ? "/api/v1/rooms/" : "/api/practice/rooms/") + view.roomId + "/";
  const abort = new AbortController();
  const { signal } = abort;
  let live = false,
    running = false,
    queued = false;
  let current: RoomVersion = view;
  let wanted = BigInt(view.observedSeq);
  let timer: number | undefined;
  let due = Date.now() + 20000;
  let retries = 0;
  async function check() {
    if (signal.aborted || document.hidden) return;
    if (!navigator.onLine) {
      offline();
      return;
    }
    if (running) {
      queued = true;
      return;
    }
    running = true;
    clearTimeout(timer);
    try {
      const session = client
        ? (await client.auth.getSession()).data.session
        : null;
      if (client && !session) {
        events.denied();
        return;
      }
      const headers: Record<string, string> = {
        ...(session
          ? { Authorization: "Bearer " + session.access_token }
          : { "x-practice": "1" }),
        "Content-Type": "application/json",
      };
      async function request(action: string) {
        const r = await fetch(path + action, {
          headers,
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
          ...(action === "heartbeat" ? { method: "POST", body: "{}" } : {}),
        });
        if ([401, 403, 404].includes(r.status) && !signal.aborted) {
          events.denied();
          abort.abort();
        }
        if (!r.ok) throw Error();
        return r.json();
      }
      if (
        view.role === "dm" &&
        current.phase === "active" &&
        Date.now() >= due
      ) {
        await request("heartbeat");
        due = Date.now() + 20000;
      }
      const version: RoomVersion = await request("version");
      if (changed(current, version)) {
        const next: RoomView = await request("view");
        if (!signal.aborted && changed(current, next)) {
          current = next;
          events.snapshot(next);
        }
      }
      if (!signal.aborted)
        events.status(
          !navigator.onLine ? "Offline" : live ? "Live" : "Polling",
        );
    } catch {
      if (!signal.aborted) events.status("Offline");
    } finally {
      running = false;
      const behind = wanted > BigInt(current.observedSeq);
      if (!behind) retries = 0;
      const interval = !client
        ? 1500
        : live
          ? 30000
          : 5000 + Math.random() * 500;
      const delay = queued
        ? 0
        : behind && retries++ < 3
          ? 250 * 2 ** retries
          : interval;
      queued = false;
      if (!signal.aborted)
        timer = window.setTimeout(
          check,
          view.role === "dm" && current.phase === "active"
            ? Math.min(delay, Math.max(1000, due - Date.now()))
            : delay,
        );
    }
  }
  const channel = (tunnelBrowser() ? null : client)
    ?.channel("room:" + view.roomId + ":" + view.epoch, {
      config: { private: true },
    })
    .on("broadcast", { event: "game.updated" }, ({ payload }) => {
      if (!/^\d{1,16}$/.test(payload?.version)) return;
      const seq = BigInt(payload.version);
      if (seq <= wanted) return;
      wanted = seq;
      void check();
    })
    .on("broadcast", { event: "room.refresh" }, check)
    .subscribe((status) => {
      if (signal.aborted) return;
      live = status === "SUBSCRIBED";
      void check();
    });
  function offline() {
    events.status("Offline");
  }
  window.addEventListener("focus", check, { signal });
  window.addEventListener("online", check, { signal });
  window.addEventListener("offline", offline, { signal });
  document.addEventListener("visibilitychange", check, { signal });
  void check();
  return () => {
    abort.abort();
    clearTimeout(timer);
    if (channel) void client?.removeChannel(channel);
  };
}
