"use client";
import { AppHeader } from "../app-header";
import { useConfirm } from "../dialog";
import { CredentialFields } from "../field";
import { browserSupabase } from "../../contracts/origin";
import DirectoryTable from "./directory";
import type { AdventureRow, CampaignRow, Paging } from "../../contracts/admin";
import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

type Catalog = {
  roles: string[];
  paging?: Paging;
  adventures?: AdventureRow[];
  campaigns?: CampaignRow[];
  drafts: {
    id: string;
    kind: string;
    slug: string;
    title: string;
    version: string;
    minimum: string;
  }[];
  releases: {
    id: string;
    slug: string;
    version: string;
    preset: string;
    current: boolean;
  }[];
};
export default function Studio() {
  const [auth] = useState(
    () =>
      createClient(
        browserSupabase(),
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
          auth: {
            storageKey: "dungeon-staff",
            persistSession: typeof window !== "undefined",
            storage:
              typeof window === "undefined" ? undefined : window.sessionStorage,
            detectSessionInUrl: false,
            autoRefreshToken: true,
          },
        },
      ).auth,
  );
  const [catalog, setCatalog] = useState<Catalog>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function post(body: unknown, signal?: AbortSignal) {
    const {
      data: { session },
    } = await auth.getSession();
    if (!session) throw Error("Sign in again.");
    const response = await fetch("/api/v1/admin", {
      signal,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok)
      throw Error(
        result?.message ||
          "Could not complete that request. Check local staff access.",
      );
    return result;
  }
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const {
      data: { subscription },
    } = auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setCatalog(undefined);
    });
    async function restore() {
      try {
        const {
          data: { session },
        } = await auth.getSession();
        if (session && !signal.aborted) {
          const result = await post({ type: "list" }, signal);
          if (!signal.aborted) setCatalog(result);
        }
      } catch (error) {
        if (!signal.aborted)
          setMessage(error instanceof Error ? error.message : "Sign in again.");
      } finally {
        if (!signal.aborted) setReady(true);
      }
    }
    void restore();
    return () => {
      controller.abort();
      subscription.unsubscribe();
    };
    // The staff auth client stays fixed throughout this page's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);
  async function run(
    task: () => Promise<string>,
    target: Omit<Paging, "total"> | undefined = catalog?.paging,
  ) {
    setBusy(true);
    setMessage("");
    try {
      const note = await task();
      setCatalog(
        await post({
          type: "list",
          view: target?.view,
          page: target?.page,
          size: target?.size,
        }),
      );
      setMessage(note);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  const { ask, confirmation } = useConfirm();
  const has = (role: string) => catalog?.roles.includes(role);
  const expected = (slug: string) =>
    catalog?.releases.find((r) => r.slug === slug && r.current)?.id ?? null;
  const input = "standard-input block w-full my-2";
  return (
    <main className={catalog ? "staff" : "mx-auto max-w-lg px-5 py-10"}>
      {confirmation}
      <AppHeader />
      <section>
        <small className="eyebrow">Staff · Local practice</small>
        {!catalog && <h1>Staff sign in</h1>}
        <fieldset disabled={!ready || busy}>
          {!ready ? (
            <p>Checking staff session…</p>
          ) : !catalog ? (
            <form
              method="post"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(async () => {
                  const { error } = await auth.signInWithPassword({
                    email: String(data.get("email")),
                    password: String(data.get("password")),
                  });
                  if (error) throw Error("Check your local staff credentials.");
                  return "Signed in.";
                });
              }}
            >
              <CredentialFields staff />
              <button className="primary">Sign in</button>
            </form>
          ) : (
            <>
              <div className="toolbar">
                <h1>Adventure workshop</h1>
                <button onClick={() => run(async () => "Updated.")}>
                  Refresh
                </button>
                <button
                  onClick={() => {
                    setBusy(true);
                    void auth
                      .signOut({ scope: "local" })
                      .then(({ error }) => {
                        if (error) {
                          window.sessionStorage.removeItem("dungeon-staff");
                          window.location.reload();
                        }
                      })
                      .finally(() => setBusy(false));
                    setCatalog(undefined);
                    setMessage("");
                  }}
                >
                  Sign out
                </button>
              </div>
              {catalog.paging && (
                <DirectoryTable
                  paging={catalog.paging}
                  adventures={catalog.adventures}
                  campaigns={catalog.campaigns}
                  navigate={(view, page, size) =>
                    void run(async () => "", { view, page, size })
                  }
                  removeCampaign={({
                    roomId,
                    title,
                    phase,
                    players,
                    observedSeq,
                    epoch,
                  }) => {
                    ask({
                      title: "Delete this campaign?",
                      text: `“${title}” (room ${roomId.slice(0, 8)}, ${phase})?\n\nThe GM and ${players} ${players === 1 ? "player" : "players"} will lose access. All progress, history, invitations and return codes for this room will be erased. The adventure and other rooms will stay intact.\n\nThis cannot be undone.`,
                      confirm: "Delete campaign",
                      danger: true,
                      onConfirm: () => {
                        void run(async () => {
                          await post({
                            type: "deleteCampaign",
                            roomId,
                            phase,
                            observedSeq,
                            epoch,
                          });
                          return "Campaign deleted.";
                        });
                      },
                    });
                  }}
                  remove={(a) => {
                    ask({
                      title: "Delete this adventure?",
                      text: `“${a.title || "Untitled adventure"}” by ${a.creator}? This removes the saved draft and unused hosting passes. Existing rooms keep their copies. This cannot be undone.`,
                      confirm: "Delete adventure",
                      danger: true,
                      onConfirm: () => {
                        void run(async () => {
                          await post({
                            type: "deleteAdventure",
                            id: a.id,
                            revision: a.revision,
                          });
                          return "Adventure deleted.";
                        });
                      },
                    });
                  }}
                />
              )}
              {has("author") && (
                <form
                  className="mt-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const file = new FormData(e.currentTarget).get(
                      "file",
                    ) as File;
                    void run(async () => {
                      if (file.size > 1048576)
                        throw Error("Choose a JSON file up to 1 MiB.");
                      let document;
                      try {
                        document = JSON.parse(await file.text());
                      } catch {
                        throw Error("Check JSON syntax.");
                      }
                      const { simulation: s } = await post({
                        type: "draft",
                        kind: "campaign",
                        requestId: crypto.randomUUID(),
                        document,
                      });
                      return `Draft saved. Accept path ${s.accept.result} in ${s.accept.steps} moves. Skip path ${s.skip.result} in ${s.skip.steps} moves.`;
                    });
                  }}
                >
                  <small className="eyebrow">Campaign draft</small>
                  <label>
                    Adventure JSON
                    <input
                      className={input}
                      type="file"
                      name="file"
                      accept=".json"
                      required
                    />
                  </label>
                  <button>Validate and run practice bots</button>
                </form>
              )}
              {has("designer") && (
                <form
                  className="mt-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void run(async () => {
                      await post({
                        type: "draft",
                        kind: "preset",
                        requestId: crypto.randomUUID(),
                        document: {
                          version: data.get("version"),
                          minimumGuests: Number(data.get("minimum")),
                        },
                      });
                      return "Preset saved.";
                    });
                  }}
                >
                  <small className="eyebrow">Practice preset</small>
                  <label>
                    Preset version
                    <input
                      className={input}
                      name="version"
                      required
                      placeholder="practice-v2"
                    />
                  </label>
                  <label>
                    Minimum guests
                    <input
                      className={input}
                      name="minimum"
                      type="number"
                      min={1}
                      max={6}
                      defaultValue={1}
                      required
                    />
                  </label>
                  <button>Save preset</button>
                </form>
              )}
              {has("publisher") && (
                <form
                  className="mt-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    const draft = catalog.drafts.find(
                      (d) => d.id === data.get("campaign"),
                    )!;
                    void run(async () => {
                      await post({
                        type: "publish",
                        requestId: crypto.randomUUID(),
                        campaign: draft.id,
                        preset: data.get("preset"),
                        expected: expected(draft.slug),
                      });
                      return "Published for new practice rooms.";
                    });
                  }}
                >
                  <small className="eyebrow">Publish for new rooms</small>
                  {["campaign", "preset"].map((kind) => (
                    <label key={kind}>
                      Choose {kind}
                      <select
                        name={kind}
                        required
                        className={input}
                        defaultValue=""
                      >
                        <option value="">Select a draft</option>
                        {catalog.drafts
                          .filter((d) => d.kind === kind)
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.title || d.minimum + " guests"} · {d.version} ·{" "}
                              {d.id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                  <button className="choice">Publish selection</button>
                </form>
              )}
              {catalog.roles.some((role) => role !== "operator") && (
                <footer>
                  <small className="eyebrow">Release history</small>
                  {catalog.releases.map((r) => (
                    <div className="my-3" key={r.id}>
                      {r.slug} · {r.version} · {r.preset}{" "}
                      {r.current
                        ? " · Current"
                        : has("publisher") && (
                            <button
                              aria-label={`Restore ${r.slug} ${r.version} with ${r.preset}`}
                              onClick={() =>
                                run(async () => {
                                  await post({
                                    type: "restore",
                                    release: r.id,
                                    requestId: crypto.randomUUID(),
                                    expected: expected(r.slug),
                                  });
                                  return "Restored for new rooms.";
                                })
                              }
                            >
                              Restore
                            </button>
                          )}
                    </div>
                  ))}
                </footer>
              )}
            </>
          )}
        </fieldset>
        <p role="status">{busy ? "Working…" : message}</p>
      </section>
    </main>
  );
}
