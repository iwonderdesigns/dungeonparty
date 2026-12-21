"use client";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

type Catalog = {
  roles: string[];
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
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
          auth: {
            storageKey: "dungeon-staff",
            persistSession: false,
            detectSessionInUrl: false,
            autoRefreshToken: false,
          },
        },
      ).auth,
  );
  const [catalog, setCatalog] = useState<Catalog>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function post(body: unknown) {
    const {
      data: { session },
    } = await auth.getSession();
    if (!session) throw Error("Sign in again.");
    const response = await fetch("/api/v1/admin", {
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
  async function run(task: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      const note = await task();
      setCatalog(await post({ type: "list" }));
      setMessage(note);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  const has = (role: string) => catalog?.roles.includes(role);
  const expected = (slug: string) =>
    catalog?.releases.find((r) => r.slug === slug && r.current)?.id ?? null;
  const input = "block w-full border border-[#736b91] bg-[#141323] p-3 my-2";
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <header>◆ Dungeon Party</header>
      <section>
        <small>Staff · Local practice</small>
        <h1>Adventure workshop</h1>
        <fieldset disabled={busy}>
          {!catalog ? (
            <form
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
              <label>
                Staff email
                <input className={input} required type="email" name="email" />
              </label>
              <label>
                Password
                <input
                  className={input}
                  required
                  type="password"
                  name="password"
                />
              </label>
              <button className="choice">Sign in</button>
            </form>
          ) : (
            <>
              <div className="flex justify-between">
                <button onClick={() => run(async () => "Updated.")}>
                  Refresh
                </button>
                <button
                  onClick={() => {
                    void auth.signOut({ scope: "local" });
                    setCatalog(undefined);
                    setMessage("");
                  }}
                >
                  Sign out
                </button>
              </div>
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
                  <small>Campaign draft</small>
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
                  <small>Practice preset</small>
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
                      min={2}
                      max={6}
                      defaultValue={2}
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
                  <small>Publish for new rooms</small>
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
              <footer>
                <small>Release history</small>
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
            </>
          )}
        </fieldset>
        <p role="status">{busy ? "Working…" : message}</p>
      </section>
    </main>
  );
}
