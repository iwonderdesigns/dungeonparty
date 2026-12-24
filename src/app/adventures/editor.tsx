"use client";
import { MarkdownField } from "../markdown-field";
import StoryMap from "./story-map";
import { Dropdown } from "./dropdown";
import { TabControl } from "../tab-control";
import { IconButton } from "../icon-button";
import { SealCheckIcon } from "@phosphor-icons/react/dist/csr/SealCheck";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { LockKeyIcon } from "@phosphor-icons/react/dist/csr/LockKey";
import { SceneMap } from "../scene-map";
import { RichText } from "../rich-text";
import { layout } from "../../contracts/maps";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import {
  blankAction,
  blankScene,
  narration,
  type Draft,
  type SceneDraft,
} from "../../contracts/adventure";
import type { Api } from "./workshop";
const adventureTabs = ["Overview", "Story Map", "Items & Facts"] as const;

export default function Editor({
  background,
  draft,
  revision,
  id,
  api,
  copy,
}: {
  background: (source: File | string) => Promise<Response>;
  draft: Draft;
  revision: number;
  id: string;
  api: Api;
  copy: (d: Draft) => Promise<void>;
}) {
  const [selected, select] = useState<string>();
  const [mapping, setMapping] = useState(false);
  const router = useRouter();
  const [doc, D] = useState(draft),
    [saved, S] = useState(draft),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [msg, M] = useState(""),
    [page, P] = useState("Overview"),
    [dm, G] = useState(false);
  const rev = useRef(revision),
    undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([]);
  const dirty = saved !== doc;
  useEffect(() => {
    if (!dirty && !busy) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    const timer =
      !busy && !error
        ? setTimeout(() => {
            B(true);
            api<{ revision: number }>({
              op: "save",
              id,
              revision: rev.current,
              draft: doc,
            })
              .then((r) => {
                rev.current = r.revision;
                S(doc);
              })
              .catch((e) => E(e.message))
              .finally(() => B(false));
          }, 650)
        : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [doc, dirty, busy, error, id, api]);
  const d = structuredClone(doc);
  for (const scene of d.scenes) scene.sceneMap ??= layout();
  function patch<T extends object>(target: T, changes: Partial<T>) {
    Object.assign(target, changes);
  }
  function commit() {
    undo.current = [...undo.current.slice(-49), doc];
    redo.current = [];
    D(d);
    M("");
  }
  function travel(from: Draft[], to: Draft[]) {
    const next = from.pop();
    if (next) {
      to.push(doc);
      D(next);
      M("");
    }
  }
  function field(
    label: string,
    value: string,
    set: (v: string) => void,
    long = false,
  ) {
    const props = {
      value,
      maxLength: 1800,
      onChange: (e: { target: { value: string } }) => {
        set(e.target.value);
        commit();
      },
    };
    if (long) return <MarkdownField label={label} {...props} />;
    return (
      <label>
        {label}
        <input {...props} />
      </label>
    );
  }
  const scenes = d.scenes.map((s) => [s.id, s.name || "Unnamed scene"]);
  const things = d.things.map((t) => [t.id, t.name || "Unnamed"]);
  function pick(
    label: string,
    value: string,
    set: (v: string) => void,
    options = things,
    empty = "None",
  ) {
    return (
      <label>
        {label}
        <Dropdown
          value={value}
          onChange={(e) => {
            set(e.target.value);
            commit();
          }}
        >
          {empty && <option value="">{empty}</option>}
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Dropdown>
      </label>
    );
  }
  function sceneFields(s: SceneDraft) {
    return (
      <>
        {field("Scene name", s.name, (v) => patch(s, { name: v }))}
        {field("Read aloud", s.read, (v) => patch(s, { read: v }), true)}
        {field("Goal", s.goal, (v) => patch(s, { goal: v }), true)}
        <aside>
          {field("GM secret", s.secret, (v) => patch(s, { secret: v }), true)}
          {field(
            "Discovery cue · when players investigate",
            s.clue,
            (v) => patch(s, { clue: v }),
            true,
          )}
        </aside>
        <label>
          <input
            type="checkbox"
            checked={s.ending}
            disabled={!!(s.actions.length + s.exits.length)}
            onChange={() => {
              patch(s, { ending: !s.ending });
              commit();
            }}
          />{" "}
          Ending · requires no actions or routes
        </label>
      </>
    );
  }
  function routeEditor(s: SceneDraft, n: number, close?: () => void) {
    const e = s.exits[n];
    return (
      <article key={n}>
        {field("Route label", e.label, (v) => (e.label = v))}
        {pick("Destination", e.to, (v) => (e.to = v), scenes, "Choose scene")}
        {pick("Requires", e.when, (v) => (e.when = v))}
        <button
          onClick={() => {
            s.exits.splice(n, 1);
            close?.();
            commit();
          }}
        >
          Remove route
        </button>
      </article>
    );
  }
  function routeFields(s: SceneDraft) {
    return (
      <>
        <h2>Routes</h2>
        {s.exits.map((_, n) => routeEditor(s, n))}

        <button
          onClick={() => {
            s.exits.push({ label: "", to: "", when: "" });
            commit();
          }}
        >
          ＋ Route
        </button>
      </>
    );
  }
  const i = d.scenes.findIndex((s) => s.id === page),
    s = d.scenes[i];
  const activeTab = adventureTabs.find((tab) => tab === page) ?? "Story Map";
  function chooseTab(tab: (typeof adventureTabs)[number]) {
    if (s) select(s.id);
    setMapping(false);
    P(tab);
  }
  function duplicateScene() {
    const next = {
      ...s,
      storyPosition: undefined,
      id: blankScene().id,
      name: s.name + " copy",
    };
    d.scenes.splice(i + 1, 0, next);
    commit();
    select(next.id);
    P("Story Map");
  }
  async function check(to?: string) {
    try {
      await api({ op: "check", id, revision: rev.current });
      if (to) router.push("/adventures/" + id + "/" + to);
      else M("Ready to rehearse. Test each route before hosting.");
    } catch (e) {
      const m = (e as Error).message;
      const target =
        d.scenes.find((x) => m.includes(x.id)) ??
        d.scenes[Number(m.match(/scenes\.(\d+)/)?.[1])];
      P(target?.id ?? (m.includes("fact") ? "Items & Facts" : "Overview"));
      M(target ? m.replace(target.id, target.name) : m);
    }
  }
  const reached = new Set([d.entry]);
  for (const key of reached)
    d.scenes.find((x) => x.id === key)?.exits.forEach((e) => reached.add(e.to));
  return (
    <>
      <div className="tools">
        <small aria-live="polite">
          {error ? "Save failed" : dirty || busy ? "Saving…" : "✓ Saved"}
        </small>
        <fieldset
          className="adventure-actions"
          disabled={dirty || busy || !!error}
        >
          <IconButton
            label="Check"
            info="Check adventure readiness"
            onClick={() => check()}
          >
            <SealCheckIcon />
          </IconButton>
          <IconButton label="Rehearse" onClick={() => check("preview")}>
            <PlayIcon />
          </IconButton>
          <IconButton
            label="Host privately"
            className="gold"
            onClick={() => check("host")}
          >
            <LockKeyIcon />
          </IconButton>
        </fieldset>
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={() => E("")}>Retry</button>
          <button onClick={() => copy(doc).catch((e) => E(e.message))}>
            Save a copy
          </button>
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
      <TabControl
        label="Adventure"
        tabs={adventureTabs}
        tab={activeTab}
        onSelect={chooseTab}
      />
      {adventureTabs
        .filter((tab) => tab !== activeTab)
        .map((tab) => (
          <div
            key={tab}
            hidden
            role="tabpanel"
            id={"panel-" + tab.replaceAll(" ", "-")}
            aria-labelledby={"tab-" + tab.replaceAll(" ", "-")}
          />
        ))}
      <div
        role="tabpanel"
        id={"panel-" + activeTab.replaceAll(" ", "-")}
        aria-labelledby={"tab-" + activeTab.replaceAll(" ", "-")}
        className={mapping && s ? "desk mapping" : "desk"}
      >
        {s && (
          <div className="scene-tools">
            <button onClick={() => chooseTab("Story Map")}>
              ← Back to Story Map
            </button>
            <TabControl
              label="Scene"
              tabs={["Scene details", "Scene map"]}
              tab={mapping ? "Scene map" : "Scene details"}
              onSelect={(name) => setMapping(name === "Scene map")}
            />
          </div>
        )}
        <section>
          {s && (
            <div
              role="tabpanel"
              id="panel-Scene-map"
              aria-labelledby="tab-Scene-map"
              hidden={!mapping}
            >
              {mapping && (
                <SceneMap
                  title={s.name}
                  undo={() => travel(undo.current, redo.current)}
                  redo={() => travel(redo.current, undo.current)}
                  key={s.id}
                  board={s.sceneMap ?? layout()}
                  map={s.sceneMap ?? layout()}
                  save={(m) => {
                    patch(s, { sceneMap: m });
                    commit();
                  }}
                />
              )}
            </div>
          )}
          {s && mapping ? (
            <div
              role="tabpanel"
              id="panel-Scene-details"
              aria-labelledby="tab-Scene-details"
              hidden
            />
          ) : page === "Items & Facts" ? (
            <>
              <h1>Items & Facts</h1>
              <p>
                Actions can give an item or make a fact true. Use these to
                unlock later choices.
              </p>
              {d.things.map((t, n) => (
                <article key={t.id}>
                  {field(t.item ? "Item" : "Fact", t.name, (v) => (t.name = v))}
                  <button
                    onClick={() => {
                      if (
                        d.scenes.some(
                          (x) =>
                            x.actions.some((a) =>
                              [a.when, a.effect, a.loss].includes(t.id),
                            ) || x.exits.some((e) => e.when === t.id),
                        )
                      )
                        return M(
                          "Remove references in actions and routes first.",
                        );
                      d.things.splice(n, 1);
                      commit();
                    }}
                  >
                    Remove
                  </button>
                </article>
              ))}
              {["Item", "Fact"].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    d.things.push({
                      id: "t" + crypto.randomUUID(),
                      name: "",
                      item: k === "Item",
                    });
                    commit();
                  }}
                >
                  ＋ {k}
                </button>
              ))}
            </>
          ) : page === "Story Map" ? (
            <StoryMap
              background={background}
              changeRegions={(regions) => {
                patch(d, { regions });
                commit();
              }}
              changeBackground={(asset) => {
                patch(d, { storyBackground: asset });
                commit();
              }}
              undo={() => travel(undo.current, redo.current)}
              redo={() => travel(redo.current, undo.current)}
              selected={selected ?? d.entry}
              select={select}
              draft={d}
              reached={reached}
              routeEditor={routeEditor}
              inspector={(scene) => (
                <>
                  {sceneFields(scene)}
                  {!scene.ending && routeFields(scene)}
                </>
              )}
              commit={commit}
              open={(id) => {
                setMapping(false);
                P(id);
              }}
            />
          ) : !s ? (
            <>
              <h1>Adventure overview</h1>
              {field("Title", d.title, (v) => patch(d, { title: v }))}
              {field(
                "Introduction · read at the start",
                d.intro,
                (v) => patch(d, { intro: v }),
                true,
              )}
              {field(
                "GM background · private",
                d.background,
                (v) => patch(d, { background: v }),
                true,
              )}
              {pick(
                "Opening scene",
                d.entry,
                (v) => patch(d, { entry: v }),
                scenes,
                "",
              )}
            </>
          ) : (
            <div
              role="tabpanel"
              id="panel-Scene-details"
              aria-labelledby="tab-Scene-details"
            >
              <small>Scene {i + 1}</small>
              {sceneFields(s)}
              {!s.ending && (
                <>
                  <h2>Actions</h2>
                  {s.actions.map((a, n) => (
                    <article key={n}>
                      {field("Player choice", a.label, (v) => (a.label = v))}
                      {pick("Requires", a.when, (v) => (a.when = v))}
                      {pick(
                        "Ability check",
                        a.ability,
                        (v) => (a.ability = v as typeof a.ability),
                        ["str", "dex", "con", "int", "wis", "cha"].map((k) => [
                          k,
                          k.toUpperCase(),
                        ]),
                      )}
                      {a.ability && (
                        <>
                          {field("Skill", a.skill, (v) => (a.skill = v))}
                          <label>
                            Difficulty
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={a.dc}
                              onChange={(e) => {
                                a.dc = Number(e.target.value);
                                commit();
                              }}
                            />
                          </label>
                        </>
                      )}
                      {field(
                        "Success",
                        a.success,
                        (v) => (a.success = v),
                        true,
                      )}
                      {pick(
                        "Give item or set fact",
                        a.effect,
                        (v) => (a.effect = v),
                      )}
                      {a.ability && (
                        <>
                          {field(
                            "Failure",
                            a.failure,
                            (v) => (a.failure = v),
                            true,
                          )}
                          {pick(
                            "On failure give or set",
                            a.loss,
                            (v) => (a.loss = v),
                          )}
                        </>
                      )}
                      <button
                        onClick={() => {
                          s.actions.splice(n, 1);
                          commit();
                        }}
                      >
                        Remove action
                      </button>
                    </article>
                  ))}
                  <button
                    onClick={() => {
                      s.actions.push(blankAction());
                      commit();
                    }}
                  >
                    ＋ Action
                  </button>
                  {routeFields(s)}
                </>
              )}
              <hr />
              {[-1, 1].map((step) => (
                <button
                  key={step}
                  disabled={!d.scenes[i + step]}
                  onClick={() => {
                    d.scenes.splice(i, 1);
                    d.scenes.splice(i + step, 0, s);
                    commit();
                  }}
                >
                  {step < 0 ? "↑ Earlier" : "↓ Later"}
                </button>
              ))}
              <button disabled={scenes.length >= 100} onClick={duplicateScene}>
                Duplicate
              </button>
              <button
                disabled={scenes.length === 1}
                onClick={() => {
                  if (confirm("Delete this scene and all incoming routes?")) {
                    d.scenes.splice(i, 1);
                    for (const region of d.regions ?? [])
                      patch(region, {
                        scenes: region.scenes.filter((id) => id !== s.id),
                      });
                    for (const x of d.scenes)
                      patch(x, { exits: x.exits.filter((e) => e.to !== s.id) });
                    if (d.entry === s.id) patch(d, { entry: d.scenes[0].id });
                    commit();
                    select(d.entry);
                    P("Story Map");
                  }
                }}
              >
                Delete
              </button>
            </div>
          )}
        </section>
        <aside hidden={page === "Story Map" || (!!s && mapping)}>
          <small>Copy preview · all choices</small>
          <button aria-current={!dm} onClick={() => G(false)}>
            Player
          </button>
          <button aria-current={dm} onClick={() => G(true)}>
            GM
          </button>
          <h2>{s?.name || d.title}</h2>
          <RichText story>{narration(d, s)}</RichText>
          <RichText>{s?.goal}</RichText>
          {s?.actions.map((a, n) => (
            <div key={n}>
              <p>◇ {a.label}</p>
              {dm && a.success && (
                <>
                  <b>Success</b>
                  <RichText>{a.success}</RichText>
                </>
              )}
              {dm && a.failure && (
                <>
                  <b>Failure</b>
                  <RichText>{a.failure}</RichText>
                </>
              )}
            </div>
          ))}
          {dm && (
            <>
              <small>Private notes</small>
              <RichText>{d.background}</RichText>
              <RichText>{s?.secret}</RichText>
              <RichText>{s?.clue}</RichText>
              {s?.exits.map((e, n) => (
                <p key={n}>→ {e.label}</p>
              ))}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
