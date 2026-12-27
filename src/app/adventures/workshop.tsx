"use client";
import { editorURL } from "./editor-location";
import { checkProblem, Readiness, type Report } from "./readiness";
import { CredentialFields } from "../field";
import { AppHeader } from "../app-header";
import { useConfirm } from "../dialog";
import { usePageTitle } from "../page-title";
import { Timestamp } from "../timestamp";
import { MoreMenu } from "../more-menu";
import { PendingButton, usePendingAction } from "../pending-button";
import Connections from "./connections";
import { browserSupabase } from "../../contracts/origin";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { useCallback, useTransition, useRef, useEffect, useState } from "react";
import { createDraft, type Draft } from "../../contracts/adventure";
import Editor, { type LeaveHandle } from "./editor";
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
type Summary = Pick<Card, "title" | "revision">;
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
    [record, R] = useState<RecordDraft | Summary>();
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
      throw Object.assign(
        Error(
          data?.message ??
            (res.status === 409
              ? "This adventure changed since you opened this page. Reload to see the latest version."
              : res.status === 403
                ? "Verify your email and sign in again."
                : "Adventure unavailable. Try again."),
        ),
        { status: res.status, issues: data?.issues },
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
      if (id)
        R(
          mode === "edit"
            ? await api<RecordDraft>({ op: "get", id })
            : await api<Summary>({ op: "summary", id }),
        );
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
  const [opening, startOpening] = useTransition();
  async function create(draft: Draft) {
    const row = await api<{ id: string }>({ op: "create", draft });
    startOpening(() => router.push("/adventures/" + row.id + "/edit"));
  }
  const [loads, setLoads] = useState(0);
  async function reload() {
    R(await api<RecordDraft>({ op: "get", id }));
    // Remount the editor with the saved draft and a fresh history.
    setLoads((count) => count + 1);
  }
  // The editor and host rooms can hold navigation until work is safe.
  const page = useRef<LeaveHandle>(null);
  const [notice, setNotice] = useState("");
  const [readiness, setReadiness] = useState<{
    id: string;
    report: Report;
    trigger: HTMLButtonElement;
  }>();
  const { run, active, busy: pending } = usePendingAction();
  const { ask, confirmation } = useConfirm();
  const busy = pending || opening;
  function perform(key: string, task: () => Promise<unknown>) {
    E("");
    setNotice("");
    setReadiness(undefined);
    run(key, task, E);
  }
  function leave(action: () => void) {
    if (page.current) page.current.leave(action);
    else action();
  }
  function navigate(href: string, event: { preventDefault: () => void }) {
    if (!page.current) return;
    event.preventDefault();
    leave(() => router.push(href));
  }
  usePageTitle(
    !login && record && !("draft" in record)
      ? (mode === "preview" ? "Rehearse" : "Host") + " · " + record.title
      : undefined,
  );
  const small = login || mode !== "edit";
  return (
    <main
      className={"work mx-auto p-5 " + (small ? "max-w-4xl" : "max-w-[1500px]")}
    >
      {confirmation}
      <AppHeader
        brand={
          <Link href="/" onNavigate={(event) => navigate("/", event)}>
            ◆ Dungeon Party
          </Link>
        }
      >
        <Link
          href="/adventures"
          onNavigate={(event) => navigate("/adventures", event)}
        >
          My adventures
        </Link>
        {!login && (
          <button
            disabled={busy}
            onClick={() =>
              leave(() =>
                perform("logout", async () => {
                  const { error } = await auth.signOut({ scope: "local" });
                  if (error) throw error;
                }),
              )
            }
          >
            Sign out
          </button>
        )}
      </AppHeader>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {login ? (
        <section className="max-w-lg mx-auto">
          <small className="eyebrow">Adventure workshop</small>
          <h1>{login}</h1>
          {!login.startsWith("Checking") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget),
                  email = String(fields.get("email")),
                  password = String(fields.get("password"));
                perform("login", async () => {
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
                    setNotice("Check your email for a link.");
                    return;
                  }
                  location.replace(
                    location.pathname === "/login"
                      ? "/adventures"
                      : location.pathname +
                          (mode === "edit" &&
                          !location.search.includes("reset=1")
                            ? location.search
                            : ""),
                  );
                });
              }}
            >
              <CredentialFields mode={login} />
              <div className="form-actions">
                <PendingButton
                  className="primary"
                  pending={active === "login" ? "Working…" : undefined}
                  disabled={busy}
                >
                  {login}
                </PendingButton>
              </div>
              <p className="account-links">
                {["Sign in", "Register", "Forgot password"]
                  .filter((v) => v !== login)
                  .map((v) => (
                    <button
                      type="button"
                      className="text-link"
                      key={v}
                      disabled={busy}
                      onClick={() => {
                        E("");
                        setNotice("");
                        L(v);
                      }}
                    >
                      {v}
                    </button>
                  ))}
              </p>
            </form>
          )}
        </section>
      ) : mode === "new" ? (
        <section>
          <small className="eyebrow">Begin a story</small>
          <h1>New adventure</h1>
          {[false, true].map((sample) => (
            <PendingButton
              disabled={busy}
              pending={active === String(sample) ? "Creating…" : undefined}
              className="choice"
              key={String(sample)}
              onClick={() =>
                perform(String(sample), () => create(createDraft(sample)))
              }
            >
              {sample
                ? "The Last Beacon · Starter template"
                : "Blank adventure"}{" "}
              →
            </PendingButton>
          ))}
        </section>
      ) : record && id ? (
        "draft" in record ? (
          <Editor
            key={loads}
            ref={page}
            background={background}
            {...record}
            id={id}
            api={api}
            copy={create}
            reload={reload}
          />
        ) : (
          <>
            <Link
              href={"/adventures/" + id + "/edit"}
              onNavigate={(event) =>
                navigate("/adventures/" + id + "/edit", event)
              }
            >
              ← Back to editor
            </Link>
            {mode === "preview" ? (
              <ImageSource value={background}>
                <Table
                  catalog={[{ title: record.title, id, party: true }]}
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
                ref={page}
                catalog={[{ id: "private", title: record.title, minimum: 1 }]}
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
          {readiness && !pending && (
            <Readiness
              report={readiness.report}
              trigger={readiness.trigger}
              close={() => setReadiness(undefined)}
              open={(view) => {
                const url = editorURL(
                  new URL(
                    "/adventures/" + readiness.id + "/edit",
                    location.origin,
                  ),
                  view,
                );
                router.push(url.pathname + url.search);
              }}
            />
          )}
          <div className="landscape" />
          <section>
            <small className="eyebrow">Private library</small>
            <h1>My adventures</h1>
            <Link className="primary" href="/adventures/new">
              ＋ New adventure
            </Link>
            {!cards.length && (
              <p>
                Start with a blank page or explore a working lighthouse mystery.
              </p>
            )}
            {cards.map((c) => (
              <article key={c.id}>
                <small className="eyebrow">
                  {c.count} {c.count === 1 ? "scene" : "scenes"} ·{" "}
                  <Timestamp value={c.updated} />
                </small>
                <h2>{c.title || "Untitled"}</h2>
                <div className="form-actions">
                  <Link
                    className="primary"
                    href={"/adventures/" + c.id + "/edit"}
                    aria-label={"Edit " + (c.title || "Untitled")}
                  >
                    Edit
                  </Link>
                  <PendingButton
                    disabled={busy}
                    pending={
                      active === "check" + c.id ? "Checking…" : undefined
                    }
                    onClick={({ currentTarget }) =>
                      perform("check" + c.id, async () => {
                        let report: Report = {};
                        try {
                          await api({
                            op: "check",
                            id: c.id,
                            revision: c.revision,
                          });
                        } catch (e) {
                          report = checkProblem(e);
                        }
                        setReadiness({
                          id: c.id,
                          report,
                          trigger: currentTarget,
                        });
                      })
                    }
                  >
                    Check readiness
                  </PendingButton>
                  <MoreMenu
                    label={"More actions for " + (c.title || "Untitled")}
                    disabled={busy}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        perform("copy" + c.id, async () => {
                          const r = await api<RecordDraft>({
                            op: "get",
                            id: c.id,
                          });
                          await create({
                            ...r.draft,
                            title: r.draft.title + " copy",
                          });
                        })
                      }
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() =>
                        ask({
                          title: "Archive this adventure?",
                          text: `“${c.title || "Untitled"}” will leave your library. Rooms already hosting it keep their copy.`,
                          confirm: "Archive",
                          danger: true,
                          onConfirm: () =>
                            perform("archive" + c.id, async () => {
                              await api({
                                op: "archive",
                                id: c.id,
                                revision: c.revision,
                              });
                              C(cards.filter((x) => x !== c));
                            }),
                        })
                      }
                    >
                      Archive
                    </button>
                  </MoreMenu>
                  {active === "copy" + c.id && (
                    <span role="status">Duplicating…</span>
                  )}
                  {active === "archive" + c.id && (
                    <span role="status">Archiving…</span>
                  )}
                </div>
              </article>
            ))}
            {agents && <Connections auth={auth} />}
          </section>
        </>
      )}
    </main>
  );
}
