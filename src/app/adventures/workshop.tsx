"use client";
import Connections from "./connections";
import { browserSupabase } from "../../contracts/origin";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { createDraft, type Draft } from "../../contracts/adventure";
import Editor from "./editor";
import { ImageSource } from "../adventure-image";
import Table from "../table";
import Rooms from "../rooms";
import "./workshop.css";
type Card = {
  title: string;
  count: number;
  updated: string;
  id: string;
  revision: number;
};
type RecordDraft = { revision: number; draft: Draft };
export type Api = <T>(input: unknown, seat?: string) => Promise<T>;
function createWorkshopAuth() {
  return createClient(
    browserSupabase(),
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storageKey: "dungeon-creator" } },
  ).auth;
}

// Keep one creator session across client-side navigation, never across SSR requests.
let browserAuth: ReturnType<typeof createWorkshopAuth> | undefined;
export default function Workshop({
  id,
  mode,
  agents,
}: {
  id?: string;
  mode: string;
  agents?: boolean;
}) {
  const router = useRouter();
  const [auth] = useState(() =>
    typeof window === "undefined"
      ? createWorkshopAuth()
      : (browserAuth ??= createWorkshopAuth()),
  );
  const [tab] = useState(() => crypto.randomUUID());
  const [login, L] = useState("Checking account…"),
    [error, E] = useState(""),
    [cards, C] = useState<Card[]>([]),
    [record, R] = useState<RecordDraft>();
  const background = useCallback(
    async (source: File | string) => {
      const session = (await auth.getSession()).data.session;
      if (!session || !id) throw Error("Sign in again.");
      const upload = typeof source !== "string";
      const response = await fetch(
        "/api/v1/story-background/" + id + (upload ? "" : "/" + source),
        {
          headers: { Authorization: "Bearer " + session.access_token },
          ...(upload ? { method: "POST", body: source } : {}),
        },
      );
      if (!response.ok)
        throw Error(
          response.status === 422
            ? "Choose a still PNG, JPEG or WebP up to 32 megapixels. Try a smaller image."
            : "Could not " +
                (upload ? "upload" : "load") +
                " the image. Try again.",
        );
      return response;
    },
    [auth, id],
  );
  async function request(input: unknown, seat?: string) {
    const session = (await auth.getSession()).data.session;
    if (!session) throw Error("Sign in again");
    return fetch("/api/v1/workshop", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json",
        ...(seat ? { "x-seat": seat } : {}),
      },
      body: JSON.stringify(input),
    });
  }
  const api: Api = async (input, seat) => {
    const res = await request(input, seat);
    const data = await res.json();
    if (!res.ok)
      throw Error(
        data?.message ??
          (res.status === 409
            ? "Another version was saved. Reload or save a copy."
            : res.status === 403
              ? "Verify your email and sign in again."
              : "Adventure unavailable. Try again."),
      );
    return data;
  };
  useEffect(() => {
    const recovery =
      location.hash.includes("type=recovery") ||
      location.search.includes("reset=1");
    async function load() {
      const s = (await auth.getSession()).data.session;
      if (!s) return L("Sign in");
      if (recovery) return L("Set password");
      if (id) R(await api<RecordDraft>({ op: "get", id }));
      else if (mode === "list") C(await api<Card[]>({ op: "list" }));
      L("");
    }
    load().catch((e) => {
      E(e.message);
      L("Sign in");
    });
    const sub = auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") location.replace("/login");
      if (event === "PASSWORD_RECOVERY") L("Set password");
    });
    return () => sub.data.subscription.unsubscribe();
    // Load once per route. Auth refreshes are handled by the client.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, id, mode]);
  async function create(draft: Draft) {
    const row = await api<{ id: string }>({ op: "create", draft });
    router.push("/adventures/" + row.id + "/edit");
  }
  function run(task: Promise<unknown>) {
    E("");
    task.catch((e) => E(e.message));
  }
  const small = login || mode !== "edit";
  return (
    <main
      className={"work mx-auto p-5 " + (small ? "max-w-4xl" : "max-w-[1500px]")}
    >
      <header>
        <Link href="/">◆ Dungeon Party</Link>{" "}
        <Link href="/adventures">My adventures</Link>
        {!login && (
          <button onClick={() => run(auth.signOut({ scope: "local" }))}>
            Sign out
          </button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {login ? (
        <section className="max-w-lg mx-auto">
          <small>Adventure workshop</small>
          <h1>{login}</h1>
          {!login.startsWith("Checking") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget),
                  email = String(fields.get("email")),
                  password = String(fields.get("password"));
                run(
                  (async () => {
                    const url = location.origin + "/login";
                    const result =
                      login === "Register"
                        ? await auth.signUp({
                            email,
                            password,
                            options: { emailRedirectTo: url },
                          })
                        : login === "Forgot password"
                          ? await auth.resetPasswordForEmail(email, {
                              redirectTo: url + "?reset=1",
                            })
                          : login === "Set password"
                            ? await auth.updateUser({ password })
                            : await auth.signInWithPassword({
                                email,
                                password,
                              });
                    if (result.error) throw result.error;
                    if (
                      login === "Forgot password" ||
                      (login === "Register" &&
                        !(await auth.getSession()).data.session)
                    ) {
                      L("Sign in");
                      E("Check your email for a link.");
                      return;
                    }
                    location.replace(
                      location.pathname === "/login"
                        ? "/adventures"
                        : location.pathname,
                    );
                  })(),
                );
              }}
            >
              {login !== "Set password" && (
                <label>
                  Email
                  <input required type="email" name="email" />
                </label>
              )}
              {login !== "Forgot password" && (
                <label>
                  Password
                  <input
                    required
                    minLength={8}
                    name="password"
                    type="password"
                  />
                </label>
              )}
              <button className="gold">{login}</button>
              {["Sign in", "Register", "Forgot password"]
                .filter((v) => v !== login)
                .map((v) => (
                  <button type="button" key={v} onClick={() => L(v)}>
                    {v}
                  </button>
                ))}
            </form>
          )}
        </section>
      ) : mode === "new" ? (
        <section>
          <small>Begin a story</small>
          <h1>New adventure</h1>
          {[false, true].map((sample) => (
            <button
              className="choice"
              key={String(sample)}
              onClick={() => run(create(createDraft(sample)))}
            >
              {sample
                ? "The Last Beacon · Starter template"
                : "Blank adventure"}{" "}
              →
            </button>
          ))}
        </section>
      ) : record && id ? (
        mode === "edit" ? (
          <Editor
            background={background}
            {...record}
            id={id}
            api={api}
            copy={create}
          />
        ) : (
          <>
            <Link href={"/adventures/" + id + "/edit"}>← Back to editor</Link>
            {mode === "preview" ? (
              <ImageSource value={background}>
                <Table
                  catalog={[{ title: record.draft.title, id, party: true }]}
                  transport={(body) =>
                    request({
                      op: "play",
                      tab,
                      id,
                      revision: record.revision,
                      body,
                    })
                  }
                />
              </ImageSource>
            ) : (
              <Rooms
                catalog={[
                  { id: "private", title: record.draft.title, minimum: 1 },
                ]}
                prepare={async (seat) =>
                  (
                    await api<{ code: string }>(
                      { op: "host", id, revision: record.revision },
                      seat,
                    )
                  ).code
                }
              />
            )}
          </>
        )
      ) : (
        <>
          <div className="landscape" />
          <section>
            <small>Private library</small>
            <h1>My adventures</h1>
            {agents && <Connections auth={auth} />}
            <Link className="gold" href="/adventures/new">
              ＋ New adventure
            </Link>
            {!cards.length && (
              <p>
                Start with a blank page or explore a working lighthouse mystery.
              </p>
            )}
            {cards.map((c) => (
              <article key={c.id}>
                <small>
                  {c.count} scenes · {new Date(c.updated).toLocaleDateString()}
                </small>
                <h2>
                  <Link href={"/adventures/" + c.id + "/edit"}>
                    {c.title || "Untitled"} →
                  </Link>
                </h2>
                <button
                  onClick={() =>
                    run(
                      api({ op: "check", id: c.id, revision: c.revision }).then(
                        () => E("Ready to host"),
                      ),
                    )
                  }
                >
                  Check readiness
                </button>
                <button
                  onClick={() =>
                    run(
                      api<RecordDraft>({ op: "get", id: c.id }).then((r) =>
                        create({ ...r.draft, title: r.draft.title + " copy" }),
                      ),
                    )
                  }
                >
                  Duplicate
                </button>
                <button
                  onClick={() =>
                    confirm("Archive this adventure?") &&
                    run(
                      api({
                        op: "archive",
                        id: c.id,
                        revision: c.revision,
                      }).then(() => C(cards.filter((x) => x !== c))),
                    )
                  }
                >
                  Archive
                </button>
              </article>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
