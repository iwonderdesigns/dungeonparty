"use client";
import { ModalLayout } from "../modal-layout";
import { MapInteractions } from "./map-interactions";
import type { Interaction } from "../../contracts/action";
import { ActionGlyph, RouteGlyph } from "../action-glyph";
import { actionGlyph, type ItemDescription } from "../../contracts/game";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { ImageCard, ImageField, useImageUpload } from "./image-field";
import { AdventureImage, ImageSource } from "../adventure-image";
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
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  blankAction,
  blankScene,
  narration,
  maxThings,
  thingKey,
  thingNameError,
  type Draft,
  type SceneDraft,
} from "../../contracts/adventure";
import type { Api } from "./workshop";
type ActionImageSlot = "beforeImage" | "successImage" | "failureImage";
type MapSlot = { piece: string; kind: "inspect" | "collect" };
function usesThing(a: SceneAction | undefined, id: string) {
  return (
    !!a &&
    [a.when, a.effect, a.loss, a.onSuccess?.spend, a.onFailure?.spend].includes(
      id,
    )
  );
}
type PhotoTarget =
  | { kind: "scenes" | "things"; id: string }
  | {
      kind: "action";
      id: string;
      index: number;
      map?: MapSlot;
      slot: ActionImageSlot;
    };
const adventureTabs = ["Overview", "Story Map", "Items & Facts"] as const;

function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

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
  const [editing, edit] = useState<string>();
  const [mapping, setMapping] = useState(false);
  const router = useRouter();
  const [doc, D] = useState(draft),
    [saved, S] = useState(draft),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [msg, M] = useState(""),
    [activeTab, chooseTab] =
      useState<(typeof adventureTabs)[number]>("Overview"),
    [dm, G] = useState(false);
  const rev = useRef(revision),
    undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([]);
  const photos = useImageUpload(background, (target: PhotoTarget, asset) => {
    if (target.kind === "action") {
      const scene = d.scenes.find((scene) => scene.id === target.id);
      const map = target.map;
      const action = map
        ? scene?.sceneMap?.pieces.find((p) => p.id === map.piece)?.[map.kind]
        : scene?.actions[target.index];
      if (!action) return;
      action[target.slot] = asset;
    } else {
      const entry = d[target.kind].find((x) => x.id === target.id);
      if (!entry) return;
      entry.image = asset;
    }
    commit();
  });
  const dirty = saved !== doc;
  useEffect(() => {
    if (!dirty && !busy && !photos.pending) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    const timer =
      dirty && !busy && !error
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
  }, [doc, dirty, busy, error, id, api, photos.pending]);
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
      // Undo can change which action occupies the upload's target index.
      if (photos.pending?.target.kind === "action") photos.clear();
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
  function addThing(item: boolean, fields: ThingFields = { name: "" }) {
    const id = "t" + crypto.randomUUID();
    d.things.push({ id, item, ...fields });
    return id;
  }
  function pickThing(label: string, value: string, set: (id: string) => void) {
    return (
      <ThingPicker
        request={background}
        label={label}
        value={value}
        things={d.things}
        onSelect={(id) => {
          set(id);
          commit();
        }}
        onCreate={(item, fields) => {
          set(addThing(item, fields));
          commit();
        }}
      />
    );
  }
  function pick(
    label: string,
    value: string,
    set: (v: string) => void,
    options: string[][],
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
  function imageField(
    kind: "scenes" | "things",
    entry: { id: string; name: string; image?: string },
  ) {
    const label = kind === "scenes" ? "Scene image" : "Item image";
    return (
      <ImageField
        label={label}
        asset={entry.image}
        alt={entry.name || label}
        disabled={!!photos.pending}
        upload={(file) => photos.start(file, { kind, id: entry.id })}
        remove={() => {
          delete entry.image;
          commit();
        }}
      />
    );
  }
  function actionImages(scene: SceneDraft, action: SceneAction, map?: MapSlot) {
    const slots: [ActionImageSlot, string, string][] = [
      ["beforeImage", "Before Action", "Shown with the action choice."],
      ["successImage", "On Success", "Shown only if the action succeeds."],
    ];
    if (action.ability)
      slots.push([
        "failureImage",
        "On Failure",
        "Shown only if the check fails.",
      ]);
    return (
      <div className="action-images">
        {slots.map(([slot, title, hint]) => (
          <ImageCard
            key={slot}
            title={title}
            description={hint}
            asset={action[slot]}
            disabled={!!photos.pending}
            upload={(file) =>
              photos.start(file, {
                kind: "action",
                id: scene.id,
                index: scene.actions.indexOf(action),
                map,
                slot,
              })
            }
            remove={() => {
              delete action[slot];
              commit();
            }}
          />
        ))}
      </div>
    );
  }
  function actionFields(s: SceneDraft, a: Interaction, map?: MapSlot) {
    function consequences(key: "onSuccess" | "onFailure") {
      const value = a[key] ?? {};
      function update(changes: typeof value) {
        a[key] = { ...value, ...changes };
        commit();
      }
      const count = [
        value.damage,
        value.reveal,
        value.spend,
        value.encounter,
      ].filter(Boolean).length;
      return (
        <details className="outcome-effects">
          <summary>
            {key === "onSuccess" ? "Success effects" : "Failure effects"}
            {count ? " · " + count : ""}
          </summary>
          <label>
            Damage to lead hero
            <input
              type="number"
              min={0}
              max={100}
              value={value.damage ?? 0}
              onChange={(e) => update({ damage: Number(e.target.value) })}
            />
          </label>
          <small>Traps leave at least 1 HP. Use 0 for no damage.</small>
          <label>
            Remove from party inventory
            <Dropdown
              value={value.spend ?? ""}
              onChange={(e) => update({ spend: e.target.value })}
            >
              <option value="">None</option>
              {d.things
                .filter((t) => t.item)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Dropdown>
          </label>
          {value.spend && (
            <small>
              The party must have this item before attempting the action.
            </small>
          )}
          <label>
            Reveal map object
            <Dropdown
              value={value.reveal ?? ""}
              onChange={(e) => update({ reveal: e.target.value })}
            >
              <option value="">None</option>
              {value.reveal &&
                !s.sceneMap?.pieces.some((p) => p.id === value.reveal) && (
                  <option value={value.reveal}>Missing object</option>
                )}
              {s.sceneMap?.pieces
                .filter((p) => p.id !== map?.piece)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.x + 1}, {p.y + 1}
                    {p.hidden ? " · Hidden" : ""}
                  </option>
                ))}
            </Dropdown>
          </label>
          <label className="effect-toggle">
            <input
              type="checkbox"
              checked={!!value.encounter}
              onChange={(e) => update({ encounter: e.target.checked })}
            />
            Start an encounter
          </label>
          {value.encounter && (
            <>
              <label>
                Enemy name for this scene
                <input
                  maxLength={100}
                  placeholder="Guard"
                  value={s.foe ?? ""}
                  onChange={(e) => {
                    s.foe = e.target.value;
                    commit();
                  }}
                />
              </label>
              <small>One enemy per hero · 6 HP · AC 11 · 1d4 damage</small>
            </>
          )}
        </details>
      );
    }
    return (
      <>
        {field("Player choice", a.label, (v) => (a.label = v))}
        {actionImages(s, a, map)}
        {pickThing("Requires", a.when, (v) => (a.when = v))}
        <div className="action-check-fields">
          {pick(
            "Ability check",
            a.ability,
            (v) => {
              a.ability = v as typeof a.ability;
              if (!v && a.inspection === "advantage") delete a.inspection;
            },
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
        </div>
        {field("Success", a.success, (v) => (a.success = v), true)}
        {pickThing("Give item or set fact", a.effect, (v) => (a.effect = v))}
        {consequences("onSuccess")}
        {a.ability && (
          <>
            {field("Failure", a.failure, (v) => (a.failure = v), true)}
            {pickThing("On failure give or set", a.loss, (v) => (a.loss = v))}
            {consequences("onFailure")}
          </>
        )}
      </>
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
            disabled={
              !!(s.actions.length + s.exits.length) ||
              s.sceneMap?.pieces.some(
                (p) => !!p.inspect || (!!p.link && p.link.mode !== "inspect"),
              )
            }
            onChange={() => {
              patch(s, { ending: !s.ending });
              commit();
            }}
          />{" "}
          Ending · requires no actions, pickups or routes
        </label>
      </>
    );
  }
  function routeFields(e: SceneRoute) {
    return (
      <>
        {field("Route label", e.label, (v) => (e.label = v))}
        {pick("Destination", e.to, (v) => (e.to = v), scenes, "Choose scene")}
        {pickThing("Requires", e.when, (v) => (e.when = v))}
      </>
    );
  }
  function routeEditor(s: SceneDraft, n: number, close: () => void) {
    return (
      <article key={n}>
        {routeFields(s.exits[n])}
        <button
          onClick={() => {
            s.exits.splice(n, 1);
            close();
            commit();
          }}
        >
          Remove route
        </button>
      </article>
    );
  }
  const i = d.scenes.findIndex((s) => s.id === editing),
    s = d.scenes[i];
  function openScene(id: string) {
    chooseTab("Story Map");
    select(id);
    setMapping(false);
    edit(id);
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
    edit(undefined);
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
      if (target) openScene(target.id);
      else chooseTab(m.includes("fact") ? "Items & Facts" : "Overview");
      M(target ? m.replace(target.id, target.name) : m);
    }
  }
  const reached = new Set([d.entry]);
  for (const key of reached)
    d.scenes.find((x) => x.id === key)?.exits.forEach((e) => reached.add(e.to));
  const saveStatus = photos.pending
    ? "Uploading image…"
    : error
      ? "Save failed"
      : dirty || busy
        ? "Saving…"
        : "✓ Saved";
  const feedback = (
    <>
      {photos.error && (
        <p role="alert">
          {photos.error} <button onClick={photos.clear}>Dismiss</button>
        </p>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => E("")}>Retry</button>
          <button onClick={() => copy(doc).catch((e) => E(e.message))}>
            Save a copy
          </button>
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </>
  );
  const preview = (
    <aside>
      <small>Copy preview · all choices</small>
      <button aria-current={!dm} onClick={() => G(false)}>
        Player
      </button>
      <button aria-current={dm} onClick={() => G(true)}>
        GM
      </button>
      <h2>{s?.name || d.title}</h2>
      {s?.image && (
        <AdventureImage asset={s.image} alt={s.name} className="scene-art" />
      )}
      <RichText story>{narration(d, s)}</RichText>
      <RichText>{s?.goal}</RichText>
      {s?.actions.map((a, n) => (
        <div key={n}>
          <p>
            <ActionGlyph glyph={a.glyph} /> {a.label}
          </p>
          {a.beforeImage && (
            <AdventureImage
              asset={a.beforeImage}
              alt=""
              className="action-art"
            />
          )}
          {dm && (a.success || a.successImage) && (
            <>
              <b>Success</b>
              <RichText>{a.success}</RichText>
              {a.successImage && (
                <AdventureImage
                  asset={a.successImage}
                  alt="On success"
                  className="action-art"
                />
              )}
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
            <p key={n}>
              <RouteGlyph /> {e.label}
            </p>
          ))}
        </>
      )}
    </aside>
  );
  return (
    <ImageSource value={background}>
      <div className="tools">
        <small aria-live="polite">{saveStatus}</small>
        <fieldset
          className="adventure-actions"
          disabled={dirty || busy || !!error || !!photos.pending}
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
      {!s && feedback}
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
        className="desk"
      >
        <section>
          {activeTab === "Items & Facts" ? (
            <>
              <h1>Items & Facts</h1>
              <p>
                Actions can give an item or make a fact true. Use these to
                unlock later choices.
              </p>
              {d.things.map((t, n) => (
                <article key={t.id}>
                  {t.item && imageField("things", t)}
                  {field(t.item ? "Item" : "Fact", t.name, (v) => (t.name = v))}
                  {t.item && (
                    <ItemDescriptionFields
                      value={t}
                      change={(changes) => {
                        patch(t, changes);
                        commit();
                      }}
                    />
                  )}
                  <button
                    onClick={() => {
                      if (
                        d.scenes.some(
                          (x) =>
                            x.sceneMap?.pieces.some(
                              (p) =>
                                p.link?.item === t.id ||
                                usesThing(p.inspect, t.id) ||
                                usesThing(p.collect, t.id),
                            ) ||
                            x.actions.some((a) => usesThing(a, t.id)) ||
                            x.exits.some((e) => e.when === t.id),
                        )
                      )
                        return M(
                          "Remove references in scene maps, actions and routes first.",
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
                  disabled={d.things.length >= maxThings}
                  onClick={() => {
                    addThing(k === "Item");
                    commit();
                  }}
                >
                  ＋ {k}
                </button>
              ))}
            </>
          ) : activeTab === "Story Map" ? (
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
              commit={commit}
              open={openScene}
            />
          ) : (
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
          )}
        </section>
        {activeTab !== "Story Map" && preview}
      </div>
      {s && (
        <dialog
          ref={showDialog}
          className="scene-editor"
          aria-label="Edit Scene"
          onCancel={(event) => {
            if (event.target === event.currentTarget) edit(undefined);
          }}
        >
          <ModalLayout
            heading={
              <div className="scene-tools">
                <strong>Edit Scene</strong>
                <TabControl
                  label="Scene"
                  tabs={["Scene details", "Scene map"]}
                  tab={mapping ? "Scene map" : "Scene details"}
                  onSelect={(name) => setMapping(name === "Scene map")}
                />
                <small aria-live="polite">{saveStatus}</small>
              </div>
            }
            actions={
              <>
                {!mapping && (
                  <>
                    {[-1, 1].map((step) => (
                      <button
                        key={step}
                        className="scene-order"
                        aria-label={step < 0 ? "Earlier" : "Later"}
                        title={step < 0 ? "Earlier" : "Later"}
                        disabled={!d.scenes[i + step]}
                        onClick={() => {
                          d.scenes.splice(i, 1);
                          d.scenes.splice(i + step, 0, s);
                          commit();
                        }}
                      >
                        {step < 0 ? "↑" : "↓"}
                        <span>{step < 0 ? " Earlier" : " Later"}</span>
                      </button>
                    ))}
                    <button
                      disabled={scenes.length >= 100}
                      onClick={duplicateScene}
                    >
                      Duplicate
                    </button>
                    <button
                      disabled={scenes.length === 1}
                      onClick={() => {
                        if (
                          confirm("Delete this scene and all incoming routes?")
                        ) {
                          d.scenes.splice(i, 1);
                          for (const region of d.regions ?? [])
                            patch(region, {
                              scenes: region.scenes.filter((id) => id !== s.id),
                            });
                          for (const x of d.scenes)
                            patch(x, {
                              exits: x.exits.filter((e) => e.to !== s.id),
                            });
                          if (d.entry === s.id)
                            patch(d, { entry: d.scenes[0].id });
                          commit();
                          select(d.entry);
                          edit(undefined);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </>
                )}
                <button className="gold" onClick={() => edit(undefined)}>
                  Close
                </button>
              </>
            }
          >
            {feedback}
            <div className={mapping ? "desk mapping" : "desk"}>
              <section>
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
                      editLink={(piece, set) => {
                        const link = piece.link;
                        const rewards = s.actions.filter(
                          (a) => a.effect === link?.item,
                        );
                        function selectItem(item: string) {
                          set(item ? { item, mode: "inspect" } : undefined);
                        }
                        return (
                          <>
                            <div className="map-item-link">
                              <ThingPicker
                                itemsOnly
                                request={background}
                                label="Linked item"
                                value={link?.item ?? ""}
                                things={d.things}
                                onSelect={selectItem}
                                onEdit={(item, fields) => {
                                  patch(item, fields);
                                  commit();
                                }}
                                onCreate={(_, fields) =>
                                  selectItem(addThing(true, fields))
                                }
                              />
                              {link && (
                                <>
                                  {!s.ending && (
                                    <>
                                      <label className="effect-toggle">
                                        <input
                                          type="checkbox"
                                          checked={link.mode === "collect"}
                                          onChange={(e) =>
                                            set({
                                              ...link,
                                              mode: e.target.checked
                                                ? "collect"
                                                : "inspect",
                                            })
                                          }
                                        />
                                        Collectible
                                      </label>
                                      {link.mode !== "collect" &&
                                        (rewards.length > 0 ||
                                          link.mode === "action") && (
                                          <label className="effect-toggle">
                                            <input
                                              type="checkbox"
                                              checked={link.mode === "action"}
                                              onChange={(e) =>
                                                set({
                                                  ...link,
                                                  mode: e.target.checked
                                                    ? "action"
                                                    : "inspect",
                                                })
                                              }
                                            />
                                            Award via scene action
                                          </label>
                                        )}
                                    </>
                                  )}
                                  <p className="map-hint">
                                    {s.ending && link.mode !== "inspect"
                                      ? "Remove this link before marking an ending."
                                      : link.mode === "inspect"
                                        ? "Players can see the item and its image. They can’t take it from the map."
                                        : link.mode === "collect"
                                          ? piece.collect
                                            ? "The collection action controls pickup."
                                            : "Players can take it directly. Add a collection action below for a check or trap."
                                          : rewards.length
                                            ? "The object stays on the map. Players can propose " +
                                              rewards
                                                .map((a) => a.label)
                                                .join(" or ") +
                                              "."
                                            : "In Scene details, add an action that gives this item on success."}
                                  </p>
                                </>
                              )}
                            </div>
                            {!s.ending && (
                              <MapInteractions
                                key={piece.id}
                                piece={piece}
                                commit={(kind, action) => {
                                  piece[kind] = action;
                                  commit();
                                }}
                                status={saveStatus}
                                feedback={feedback}
                                uploading={!!photos.pending}
                                fields={(a, kind) =>
                                  actionFields(s, a, { piece: piece.id, kind })
                                }
                              />
                            )}
                          </>
                        );
                      }}
                      board={s.sceneMap ?? layout()}
                      map={s.sceneMap ?? layout()}
                      save={(m) => {
                        patch(s, { sceneMap: m });
                        commit();
                      }}
                    />
                  )}
                </div>
                {mapping ? (
                  <div
                    role="tabpanel"
                    id="panel-Scene-details"
                    aria-labelledby="tab-Scene-details"
                    hidden
                  />
                ) : (
                  <div
                    role="tabpanel"
                    id="panel-Scene-details"
                    aria-labelledby="tab-Scene-details"
                  >
                    <div className="scene-hero">
                      {imageField("scenes", s)}
                      <small>Scene {i + 1}</small>
                    </div>
                    {sceneFields(s)}
                    {!s.ending && (
                      <>
                        <SceneCards
                          kind="action"
                          uploading={photos.pending?.target.kind === "action"}
                          entries={s.actions}
                          create={blankAction}
                          draft={d}
                          commit={commit}
                          status={saveStatus}
                          feedback={feedback}
                        >
                          {(a) => actionFields(s, a)}
                        </SceneCards>
                        <SceneCards
                          kind="route"
                          entries={s.exits}
                          create={() => ({ label: "", to: "", when: "" })}
                          draft={d}
                          commit={commit}
                          status={saveStatus}
                          feedback={feedback}
                        >
                          {routeFields}
                        </SceneCards>
                      </>
                    )}
                  </div>
                )}
              </section>
              {!mapping && preview}
            </div>
          </ModalLayout>
        </dialog>
      )}
    </ImageSource>
  );
}

type ThingFields = ItemDescription & { name: string; image?: string };
function ItemDescriptionFields({
  value,
  change,
}: {
  value: ItemDescription;
  change: (changes: ItemDescription) => void;
}) {
  return (
    <>
      <MarkdownField
        label="Description"
        rows={3}
        maxLength={1800}
        value={value.description ?? ""}
        onChange={(e) => change({ description: e.target.value })}
      />
      <MarkdownField
        label="GM description · Private"
        rows={3}
        maxLength={1800}
        value={value.gmDescription ?? ""}
        onChange={(e) => change({ gmDescription: e.target.value })}
      />
    </>
  );
}

function ThingPicker({
  itemsOnly = false,
  request,
  label,
  value,
  things,
  onSelect,
  onCreate,
  onEdit,
}: {
  label: string;
  value: string;
  request: (source: File | string) => Promise<Response>;
  itemsOnly?: boolean;
  things: Draft["things"];
  onSelect: (id: string) => void;
  onEdit?: (item: Draft["things"][number], fields: ThingFields) => void;
  onCreate: (item: boolean, fields: ThingFields) => void;
}) {
  const [kind, setKind] = useState<"item" | "fact" | "edit">();
  const [name, setName] = useState("");
  const [details, setDetails] = useState<ItemDescription>({});
  const [image, setImage] = useState<string>();
  const photo = useImageUpload(request, (_: void, id) => setImage(id));
  const linked = onEdit && things.find((t) => t.item && t.id === value);
  const editing = kind === "edit";
  const title = editing ? "Edit item" : "Add " + kind;
  const error =
    kind && name.trim()
      ? thingNameError(
          thingKey(name),
          things
            .filter((t) => !editing || t.id !== value)
            .map((t) => thingKey(t.name)),
        )
      : undefined;
  function cancel() {
    photo.clear();
    setKind(undefined);
  }
  const full = things.length >= maxThings;
  return (
    <>
      {linked && (
        <button
          className="edit-linked-item"
          type="button"
          onClick={() => {
            photo.clear();
            setName(linked.name);
            setDetails({
              description: linked.description,
              gmDescription: linked.gmDescription,
            });
            setImage(linked.image);
            setKind("edit");
          }}
        >
          <PencilSimpleIcon aria-hidden="true" /> Edit item
        </button>
      )}
      <label>
        {label}
        <Dropdown
          value={value}
          onChange={(event) => {
            const id = event.target.value;
            if (id === "+item" || id === "+fact") {
              setName("");
              setDetails({});
              setImage(undefined);
              photo.clear();
              setKind(id === "+item" ? "item" : "fact");
            } else onSelect(id);
          }}
        >
          <option value="">None</option>
          {things
            .filter((t) => !itemsOnly || t.item)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || "Unnamed"}
              </option>
            ))}
          <optgroup
            label={full ? "Item and fact limit reached" : "Create new"}
            disabled={full}
          >
            <option value="+item">Add item…</option>
            {!itemsOnly && <option value="+fact">Add fact…</option>}
          </optgroup>
        </Dropdown>
      </label>
      {kind && (!editing || linked) && (
        <dialog
          className="thing-dialog"
          aria-label={title}
          ref={showDialog}
          onCancel={cancel}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || error || (!editing && full) || photo.pending)
                return;
              const fields = { name: name.trim(), image, ...details };
              if (editing) {
                if (!linked || !onEdit) return;
                onEdit(linked, fields);
              } else
                onCreate(
                  kind === "item",
                  kind === "item" ? fields : { name: fields.name },
                );
              setKind(undefined);
            }}
          >
            <ModalLayout
              heading={<h2>{title}</h2>}
              actions={
                <>
                  <button type="button" onClick={cancel}>
                    Cancel
                  </button>
                  <button
                    className="gold"
                    type="submit"
                    disabled={
                      !name.trim() ||
                      !!error ||
                      (!editing && full) ||
                      !!photo.pending
                    }
                  >
                    {editing ? "Save changes" : "Add and select"}
                  </button>
                </>
              }
            >
              {kind !== "fact" && (
                <>
                  <ImageField
                    label="Item image"
                    alt={name || "Item image"}
                    asset={image}
                    upload={(file) => photo.start(file)}
                    remove={() => setImage(undefined)}
                    disabled={!!photo.pending}
                  />
                  {photo.pending && <p role="status">Uploading image…</p>}
                  {photo.error && <p role="alert">{photo.error}</p>}
                </>
              )}
              {editing && (
                <p className="map-hint">
                  Changes apply everywhere this item is used in the adventure.
                </p>
              )}
              <label>
                {kind === "fact" ? "Fact name" : "Item name"}
                <input
                  required
                  maxLength={1800}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={!!error}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              {kind !== "fact" && (
                <ItemDescriptionFields
                  value={details}
                  change={(changes) => setDetails({ ...details, ...changes })}
                />
              )}
            </ModalLayout>
          </form>
        </dialog>
      )}
    </>
  );
}

type SceneAction = SceneDraft["actions"][number];

type SceneRoute = SceneDraft["exits"][number];

function SceneCards<T extends SceneAction | SceneRoute>({
  kind,
  uploading,
  entries,
  create,
  draft,
  commit,
  status,
  feedback,
  children,
}: {
  kind: "action" | "route";
  uploading?: boolean;
  entries: T[];
  create: () => T;
  draft: Draft;
  commit: () => void;
  status: string;
  feedback: ReactNode;
  children: (entry: T) => ReactNode;
}) {
  const [index, setIndex] = useState<number>();
  const current = index === undefined ? undefined : entries[index];
  const names = new Map(draft.things.map((t) => [t.id, t.name || "Unnamed"]));
  const add = useRef<HTMLButtonElement>(null);
  function close() {
    setIndex(undefined);
  }
  return (
    <>
      <div className="entry-heading">
        <h2>{kind === "action" ? "Actions" : "Routes"}</h2>
        <button
          ref={add}
          disabled={entries.length >= (kind === "action" ? 50 : 100)}
          aria-haspopup="dialog"
          onClick={() => {
            setIndex(entries.length);
            entries.push(create());
            commit();
          }}
        >
          ＋ Add {kind}
        </button>
      </div>
      <div className="entry-cards">
        {entries.map((a, i) => (
          <button
            key={i}
            className="entry-card"
            aria-haspopup="dialog"
            onClick={() => setIndex(i)}
          >
            <span className="entry-symbol">
              {"to" in a ? <RouteGlyph /> : <ActionGlyph glyph={a.glyph} />}
            </span>
            <span className="entry-summary">
              <strong>{a.label.trim() || "Untitled " + kind}</strong>
              <span className="entry-roll">
                {"to" in a
                  ? a.to
                    ? "Destination · " +
                      (draft.scenes.find((scene) => scene.id === a.to)?.name ||
                        "Unnamed scene")
                    : "Choose a destination"
                  : a.ability
                    ? [
                        a.ability.toUpperCase(),
                        a.skill || "No skill",
                        "DC " + a.dc,
                      ].join(" · ")
                    : "No ability check"}
              </span>
              {a.when && (
                <span>
                  Requires {names.get(a.when) || "Missing item or fact"}
                </span>
              )}
              {"to" in a && !a.when && <span>No requirements</span>}
              {"effect" in a && a.effect && (
                <span>
                  Success · {names.get(a.effect) || "Missing item or fact"}
                </span>
              )}
              {"ability" in a && a.ability && a.loss && (
                <span>
                  Failure · {names.get(a.loss) || "Missing item or fact"}
                </span>
              )}
            </span>
            <PencilSimpleIcon aria-hidden="true" size={18} />
          </button>
        ))}
      </div>
      {current && index !== undefined && (
        <dialog
          ref={showDialog}
          className="entry-editor"
          aria-label={"Edit " + kind}
          onKeyDown={(event) => {
            if (
              event.key === "Escape" &&
              !event.defaultPrevented &&
              event.target instanceof Element &&
              event.target.closest(":modal") === event.currentTarget
            ) {
              event.preventDefault();
              close();
            }
          }}
          onCancel={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <ModalLayout
            heading={
              <div className="entry-heading">
                <h2>
                  {kind === "route" && <RouteGlyph />} Edit {kind}
                </h2>
                <span aria-live="polite">{status}</span>
              </div>
            }
            actions={
              <>
                <button
                  className="remove-entry"
                  disabled={uploading}
                  onClick={() => {
                    entries.splice(index, 1);
                    commit();
                    close();
                    requestAnimationFrame(() => add.current?.focus());
                  }}
                >
                  Remove {kind}
                </button>
                <button className="gold" onClick={close}>
                  Done
                </button>
              </>
            }
          >
            {feedback}
            {"ability" in current ? (
              <fieldset className="glyph-picker">
                <legend>
                  Action glyph · {current.glyph || "hand (default)"}
                </legend>
                <div>
                  {actionGlyph.options.map((glyph) => {
                    const title =
                      glyph === "hand"
                        ? "Hand (default)"
                        : glyph[0].toUpperCase() + glyph.slice(1);
                    return (
                      <button
                        type="button"
                        key={glyph}
                        aria-label={title}
                        title={title}
                        aria-pressed={(current.glyph ?? "hand") === glyph}
                        onClick={() => {
                          if (glyph === (current.glyph ?? "hand")) return;
                          current.glyph = glyph === "hand" ? undefined : glyph;
                          commit();
                        }}
                      >
                        <ActionGlyph glyph={glyph} />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
            {children(current)}
          </ModalLayout>
        </dialog>
      )}
    </>
  );
}
