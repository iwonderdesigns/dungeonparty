"use client";
/* Each render edits its own clone of the draft, then commit() stores it. The
   React Compiler rules reject that pattern. The compiler is not enabled. */
/* eslint-disable react-hooks/immutability, react-hooks/refs */
import { checkProblem, Readiness, type Report } from "./readiness";
import { ConfirmDialog, escapeDialog, showDialog, useConfirm } from "../dialog";
import { EntryActions, EntryCard, EntryDialog } from "./entry";
import { HistoryButtons, type EditHistory } from "./history-buttons";
import { GiftIcon } from "@phosphor-icons/react/dist/csr/Gift";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import { showHint } from "../hint";
import { FlagIcon } from "@phosphor-icons/react/dist/csr/Flag";
import { PackageIcon } from "@phosphor-icons/react/dist/csr/Package";
import type { BackgroundRequest } from "./use-story-background";
import {
  thingUsage,
  type ThingUse,
  type ReferenceTarget,
  type OpenReference,
} from "./thing-usage";
import { Field } from "../field";
import { IconButton } from "../icon-button";
import { usePageTitle } from "../page-title";
import { PendingButton, usePendingAction } from "../pending-button";
import { ModalLayout } from "../modal-layout";
import { MapInteractions } from "./map-interactions";
import type { Interaction } from "../../contracts/action";
import { ActionGlyph, RouteGlyph } from "../action-glyph";
import { actionGlyph, type ItemDescription } from "../../contracts/game";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import {
  ImageCard,
  ImageControls,
  ImageField,
  useImageUpload,
} from "./image-field";
import { AdventureImage, ImageSource } from "../adventure-image";
import { MarkdownField } from "../markdown-field";
import StoryMap from "./story-map";
import { Segmented } from "../segmented";
import { Dropdown } from "../dropdown";
import { TabControl, TabPanel } from "../tab-control";
import { useHintDismiss } from "../icon-button";
import { SealCheckIcon } from "@phosphor-icons/react/dist/csr/SealCheck";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/csr/UsersThree";
import { PlayerMapPreview } from "./player-map-preview";
import { SceneMap } from "../scene-map";
import { RichText } from "../rich-text";
import { layout } from "../../contracts/maps";
import { useRouter } from "next/navigation";
import {
  useId,
  useImperativeHandle,
  useSyncExternalStore,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  blankAction,
  blankScene,
  narration,
  maxThings,
  thingKey,
  thingNameError,
  withObjectLibrary,
  type Draft,
  type SceneDraft,
} from "../../contracts/adventure";
import type { Api } from "./workshop";
import {
  adventureTabs,
  editorView,
  editorURL,
  type EditorView,
  type ThingEditor,
} from "./editor-location";

type ActionImageSlot = "beforeImage" | "successImage" | "failureImage";
type MapSlot = { piece: string; kind: "inspect" | "collect" };
type PhotoTarget =
  | { kind: "piece"; id: string; piece: string }
  | { kind: "scenes"; id: string }
  | {
      kind: "action";
      id: string;
      index: number;
      map?: MapSlot;
      slot: ActionImageSlot;
    };
// Next applies search param changes in a transition. Read the URL synchronously
// so closing a dialog restores focus in the same commit as its save.
function subscribeLocation(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("editorchange", update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("editorchange", update);
  };
}
export type LeaveHandle = { leave: (action: () => void) => void };
function outdated(error: unknown) {
  return (error as { status?: number }).status === 409;
}
export default function Editor({
  ref,
  background,
  draft,
  revision,
  id,
  api,
  copy,
  reload,
}: {
  ref?: React.Ref<LeaveHandle>;
  background: (source: File | string) => Promise<Response>;
  draft: Draft;
  revision: number;
  id: string;
  api: Api;
  copy: (d: Draft) => Promise<void>;
  reload: () => Promise<void>;
}) {
  const adventureGroup = useId(),
    sceneGroup = useId();
  const [selected, select] = useState<string>();
  const router = useRouter();
  const [doc, D] = useState(() => withObjectLibrary(draft)),
    [saved, S] = useState(doc),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [conflict, setConflict] = useState(false),
    [replacing, setReplacing] = useState(false),
    [msg, M] = useState(""),
    [dm, G] = useState(false);
  const search = useSyncExternalStore(
    subscribeLocation,
    () => location.search,
    () => "",
  );
  const view = editorView(new URLSearchParams(search), doc);
  const { tab: activeTab, thing, scene, detail, linkedItem } = view;
  const mapping = !!scene?.map;
  const sceneId = scene?.id ?? detail?.sceneId;
  const reference =
    thing?.id && sceneId ? { itemId: thing.id, sceneId } : undefined;
  function navigate(next: EditorView, replace = false) {
    const url = editorURL(new URL(location.href), next);
    if (url.href === location.href) return;
    if (replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    window.dispatchEvent(new Event("editorchange"));
  }
  function chooseTab(tab: EditorView["tab"]) {
    navigate({ tab });
  }
  function openReference(sceneId: string, target: ReferenceTarget) {
    if (target.kind === "scene" || target.kind === "piece")
      navigate({
        ...view,
        scene: {
          id: sceneId,
          map: target.kind === "piece",
          piece: target.kind === "piece" ? target.piece : undefined,
        },
      });
    else navigate({ ...view, detail: { sceneId, target } });
  }
  const [previewId, setPreviewId] = useState("");
  const { ask, confirmation } = useConfirm();
  const rev = useRef(revision),
    undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([]);
  // Refs don't render, so keep their sizes in state for the buttons.
  const [depth, setDepth] = useState({ undo: 0, redo: 0 });
  const [historySlot, setHistorySlot] = useState<HTMLDivElement | null>(null);
  const photos = useImageUpload(background, (target: PhotoTarget, asset) => {
    if (target.kind === "piece") {
      const piece = d.scenes
        .find((scene) => scene.id === target.id)
        ?.sceneMap?.pieces.find((p) => p.id === target.piece);
      if (!piece) return;
      piece.image = asset;
    } else if (target.kind === "action") {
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
  // Wait for the latest document, including edits made during a save or upload.
  const [exit, setExit] = useState<{ action: () => void }>();
  const copying = usePendingAction();
  const checking = usePendingAction();
  const [result, setResult] = useState<{
    draft: Draft;
    report: Report;
    trigger: HTMLButtonElement;
  }>();
  useImperativeHandle(
    ref,
    () => ({
      leave(action) {
        if (dirty || busy || photos.pending || photos.error)
          setExit({ action });
        else action();
      },
    }),
    [dirty, busy, photos.pending, photos.error],
  );
  useEffect(() => {
    if (!exit || dirty || busy || photos.pending || photos.error) return;
    const timer = window.setTimeout(() => {
      setExit(undefined);
      exit.action();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [exit, dirty, busy, photos.pending, photos.error]);
  useEffect(() => {
    if (!dirty && !busy && !photos.pending) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    const timer =
      dirty && !busy && !error
        ? setTimeout(
            () => {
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
                .catch((e) => {
                  setConflict(outdated(e));
                  E(e.message);
                })
                .finally(() => B(false));
            },
            exit ? 0 : 650,
          )
        : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [doc, dirty, busy, error, id, api, photos.pending, exit]);
  const d = structuredClone(doc);
  for (const scene of d.scenes) scene.sceneMap ??= layout();
  function patch<T extends object>(target: T, changes: Partial<T>) {
    Object.assign(target, changes);
  }
  function commit() {
    undo.current = [...undo.current.slice(-49), doc];
    redo.current = [];
    setDepth({ undo: undo.current.length, redo: 0 });
    D(d);
    M("");
  }
  // Take an addition that came to nothing out of the history too.
  function forgetAddition(sceneId: string) {
    if (!justAdded(undo.current, sceneId)) return;
    undo.current = undo.current.slice(0, -2);
    setDepth({ undo: undo.current.length, redo: 0 });
  }
  function travel(from: Draft[], to: Draft[]) {
    // A map opened above an unsaved item shares the adventure undo history.
    const next = from.at(-1);
    if (
      next &&
      reference &&
      (!next.things.some((thing) => thing.id === reference.itemId) ||
        !next.scenes.some((scene) => scene.id === reference.sceneId))
    ) {
      M(
        "Close the scene and item editors to undo changes that remove either one.",
      );
      return;
    }
    from.pop();
    if (next) {
      // Undo can change which action occupies the upload's target index.
      if (photos.pending?.target.kind === "action") photos.clear();
      to.push(doc);
      setDepth({ undo: undo.current.length, redo: redo.current.length });
      D(next);
      M("");
    }
  }
  const edits: EditHistory = {
    undo: () => travel(undo.current, redo.current),
    redo: () => travel(redo.current, undo.current),
    canUndo: depth.undo > 0,
    canRedo: depth.redo > 0,
  };
  function removed(name: string) {
    M(name + " removed. Choose Undo to restore it.");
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
    return <Field label={label} {...props} />;
  }
  const scenes = d.scenes.map((s) => [s.id, s.name || "Unnamed scene"]);
  function addThing(item: boolean, fields: ThingFields) {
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
          <Field
            label="Damage to lead hero"
            help="Traps leave at least 1 HP. Use 0 for no damage."
            type="number"
            min={0}
            max={100}
            value={value.damage ?? 0}
            onChange={(e) => update({ damage: Number(e.target.value) })}
          />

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
  function removeEntry(
    scene: SceneDraft,
    kind: "action" | "route",
    index: number,
    close: () => void,
  ) {
    (kind === "action" ? scene.actions : scene.exits).splice(index, 1);
    commit();
    close();
    removed(kind === "action" ? "Action" : "Route");
  }
  function routeEditor(s: SceneDraft, n: number, close: () => void) {
    return (
      <article key={n}>
        {routeFields(s.exits[n])}
        <div className="entry-actions">
          <EntryActions
            kind="route"
            close={close}
            remove={() => removeEntry(s, "route", n, close)}
          />
        </div>
      </article>
    );
  }
  const i = d.scenes.findIndex((s) => s.id === sceneId),
    s = d.scenes[i];
  const linked = d.things.find((t) => t.id === linkedItem);
  function focusAdd(kind: "action" | "route") {
    if (view.scene)
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLButtonElement>(`[data-add-entry="${kind}"]`)
          ?.focus(),
      );
  }
  function closeDetail() {
    navigate({ ...view, detail: undefined, linkedItem: undefined }, true);
  }
  function closeScene() {
    navigate({ tab: activeTab, thing }, true);
  }
  function openScene(id: string) {
    select(id);
    navigate({ tab: "Story Map", scene: { id } });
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
    closeScene();
  }
  async function check(trigger: HTMLButtonElement, to?: "preview" | "host") {
    setResult(undefined);
    try {
      await api({
        op: to === "preview" ? "preview" : "check",
        id,
        revision: rev.current,
      });
      if (to)
        setExit({ action: () => router.push("/adventures/" + id + "/" + to) });
      else setResult({ draft: doc, trigger, report: {} });
    } catch (e) {
      setResult({
        draft: doc,
        trigger,
        report: checkProblem(e, to === "preview"),
      });
    }
  }
  const reached = new Set([d.entry]);
  for (const key of reached)
    d.scenes.find((x) => x.id === key)?.exits.forEach((e) => reached.add(e.to));
  const saveStatus = checking.busy
    ? "Checking…"
    : photos.pending
      ? "Uploading image…"
      : error
        ? conflict
          ? "Newer version found"
          : "Save failed"
        : dirty || busy
          ? "Saving…"
          : "✓ Saved";
  function loadLatest() {
    copying.run("reload", reload, E);
  }
  const feedback = (
    <>
      {photos.error && (
        <p role="alert">
          {photos.error} <button onClick={photos.clear}>Dismiss</button>
        </p>
      )}
      {error && (
        <p role="alert">
          {conflict
            ? "A newer version of this adventure was saved somewhere else. " +
              (dirty
                ? "Save a copy to keep your latest edits, or load the newer version."
                : "Load it to continue.")
            : error}{" "}
          {conflict ? (
            <PendingButton
              disabled={copying.busy}
              pending={copying.active === "reload" ? "Loading…" : undefined}
              onClick={() => (dirty ? setReplacing(true) : loadLatest())}
            >
              Load newer version
            </PendingButton>
          ) : (
            <button onClick={() => E("")}>Retry</button>
          )}
          <PendingButton
            disabled={copying.busy}
            pending={copying.active === "copy" ? "Copying…" : undefined}
            onClick={() => copying.run("copy", () => copy(doc), E)}
          >
            Save a copy
          </PendingButton>
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </>
  );
  function referenceEditor(scene: SceneDraft, target: ReferenceTarget) {
    if (target.kind === "action" || target.kind === "route") {
      const entries = target.kind === "action" ? scene.actions : scene.exits;
      const current = entries[target.index];
      return (
        <SceneEntry
          current={current}
          status={saveStatus}
          feedback={feedback}
          close={() => {
            closeDetail();
            if (!untouched(current) || photos.pending) return;
            entries.splice(target.index, 1);
            commit();
            forgetAddition(scene.id);
            focusAdd(target.kind);
          }}
          uploading={photos.pending?.target.kind === "action"}
          images={"ability" in current && actionImages(scene, current)}
          commit={commit}
          remove={() => {
            removeEntry(scene, target.kind, target.index, closeDetail);
            focusAdd(target.kind);
          }}
        >
          {"ability" in current
            ? actionFields(scene, current)
            : routeFields(current)}
        </SceneEntry>
      );
    }
    if (target.kind === "inspect" || target.kind === "collect") {
      const piece = scene.sceneMap?.pieces.find((p) => p.id === target.piece);
      if (!piece) return null;
      return (
        <MapInteractions
          piece={piece}
          direct={{ kind: target.kind, close: closeDetail }}
          commit={(kind, action) => {
            piece[kind] = action;
            commit();
          }}
          status={saveStatus}
          feedback={feedback}
          uploading={!!photos.pending}
          fields={(a, kind) =>
            actionFields(scene, a, { piece: piece.id, kind })
          }
          images={(a, kind) =>
            actionImages(scene, a, { piece: piece.id, kind })
          }
        />
      );
    }
    return null;
  }
  usePageTitle(d.title.trim() || "Untitled adventure");
  const previewScene = d.scenes.find((scene) => scene.id === previewId);
  const preview = (
    <aside>
      <small className="eyebrow">Copy preview · all choices</small>
      <label>
        Preview scene
        <Dropdown
          value={previewScene?.id ?? ""}
          onChange={(event) => setPreviewId(event.target.value)}
        >
          <option value="">Introduction</option>
          {scenes.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Dropdown>
      </label>
      <Segmented
        label="Preview as"
        options={["Player", "GM"]}
        value={dm ? "GM" : "Player"}
        onChange={(role) => G(role === "GM")}
      />
      <h2>{previewScene?.name || d.title}</h2>
      {previewScene?.image && (
        <AdventureImage
          asset={previewScene.image}
          alt={previewScene.name}
          className="scene-art"
        />
      )}
      <RichText story>{narration(d, previewScene)}</RichText>
      <RichText>{previewScene?.goal}</RichText>
      {previewScene?.actions.map((a, n) => (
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
          <small className="eyebrow">Private notes</small>
          <RichText>{d.background}</RichText>
          <RichText>{previewScene?.secret}</RichText>
          <RichText>{previewScene?.clue}</RichText>
          {previewScene?.exits.map((e, n) => (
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
      {confirmation}
      {exit && (dirty || busy || photos.pending || photos.error) && (
        <div role="status">
          {error || photos.error
            ? "Resolve the error before leaving."
            : "Waiting for changes to save…"}
          <button onClick={() => setExit(undefined)}>Stay here</button>
          {error && !busy && !photos.pending && (
            <button
              onClick={() => {
                ask({
                  title: "Discard unsaved changes?",
                  text: "Changes since the last save will be lost.",
                  confirm: "Discard and leave",
                  danger: true,
                  onConfirm: () => {
                    D(saved);
                    E("");
                  },
                });
              }}
            >
              Discard changes and leave
            </button>
          )}
        </div>
      )}
      <div className="tools">
        <strong className="adventure-title">
          {d.title.trim() || "Untitled adventure"}
        </strong>
        <span className="save-status" role="status">
          {saveStatus}
        </span>
        {/* The Story Map fills this slot, since outlines have their own history. */}
        <div ref={setHistorySlot}>
          {activeTab !== "Story Map" && <HistoryButtons history={edits} />}
        </div>
        <fieldset
          className="adventure-actions"
          disabled={
            dirty || busy || !!error || !!photos.pending || checking.busy
          }
        >
          <button
            onClick={({ currentTarget }) =>
              checking.run("check", () => check(currentTarget), E)
            }
          >
            <SealCheckIcon aria-hidden="true" /> Check readiness
          </button>
          <button
            onClick={({ currentTarget }) =>
              checking.run("preview", () => check(currentTarget, "preview"), E)
            }
          >
            <PlayIcon aria-hidden="true" /> Rehearse
          </button>
          <button
            className="primary"
            onClick={({ currentTarget }) =>
              checking.run("host", () => check(currentTarget, "host"), E)
            }
          >
            <UsersThreeIcon aria-hidden="true" /> Host privately
          </button>
        </fieldset>
      </div>
      {result?.draft === doc && !checking.busy && (
        <Readiness
          report={result.report}
          trigger={result.trigger}
          close={() => setResult(undefined)}
          open={(view) => {
            if (view.scene) select(view.scene.id);
            navigate(view);
          }}
        />
      )}
      {!s && feedback}
      <TabControl
        group={adventureGroup}
        label="Adventure"
        tabs={adventureTabs}
        tab={activeTab}
        onSelect={chooseTab}
      />
      {adventureTabs
        .filter((tab) => tab !== activeTab)
        .map((tab) => (
          <TabPanel key={tab} group={adventureGroup} name={tab} hidden />
        ))}
      <TabPanel group={adventureGroup} name={activeTab} className="desk">
        <section>
          {activeTab === "Items & Facts" ? (
            <ThingLibrary
              draft={d}
              request={background}
              editor={thing}
              setEditor={(editor) =>
                navigate({ tab: activeTab, thing: editor }, !editor)
              }
              openReference={openReference}
              save={(item, fields, entry) => {
                if (entry) patch(entry, fields);
                else addThing(item, fields);
                commit();
              }}
              remove={(entry) => {
                d.things = d.things.filter((t) => t.id !== entry.id);
                commit();
                removed(entry.item ? "Item" : "Fact");
              }}
            />
          ) : activeTab === "Story Map" ? (
            <StoryMap
              background={background}
              changeRegions={(regions) => {
                const fewer = regions.length < (d.regions?.length ?? 0);
                patch(d, { regions });
                commit();
                if (fewer) removed("Region");
              }}
              changeBackground={(asset) => {
                patch(d, { storyBackground: asset });
                commit();
              }}
              history={edits}
              historySlot={historySlot}
              selected={scene?.id ?? selected ?? d.entry}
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
        {activeTab === "Overview" && preview}
      </TabPanel>
      {s && scene && (
        <dialog
          ref={showDialog}
          className="scene-editor"
          aria-labelledby={sceneGroup + "-title"}
          onKeyDown={escapeDialog(closeScene)}
          onCancel={(event) => {
            if (event.target === event.currentTarget) closeScene();
          }}
        >
          <ModalLayout
            heading={
              <div className="scene-tools">
                <h2 id={sceneGroup + "-title"} tabIndex={-1} data-first-focus>
                  Edit scene · {s.name.trim() || "Unnamed scene"}
                </h2>
                <span className="save-status" role="status">
                  {saveStatus}
                </span>
                <HistoryButtons history={edits} />
                <TabControl
                  group={sceneGroup}
                  label="Scene"
                  tabs={["Scene details", "Scene map"]}
                  tab={mapping ? "Scene map" : "Scene details"}
                  onSelect={(name) =>
                    navigate(
                      {
                        ...view,
                        scene: { id: s.id, map: name === "Scene map" },
                      },
                      true,
                    )
                  }
                />
              </div>
            }
            actions={
              <>
                {mapping && (
                  <PlayerMapPreview api={api} id={id} draft={d} scene={s} />
                )}
                {!mapping && (
                  <>
                    <button
                      className="danger"
                      disabled={scenes.length === 1}
                      onClick={() => {
                        ask({
                          title: "Delete this scene?",
                          text: `“${s.name.trim() || "Unnamed scene"}” and every route leading to it will be removed. You can undo this until you leave the editor.`,
                          confirm: "Delete scene",
                          danger: true,
                          onConfirm: () => {
                            d.scenes.splice(i, 1);
                            for (const region of d.regions ?? [])
                              patch(region, {
                                scenes: region.scenes.filter(
                                  (id) => id !== s.id,
                                ),
                              });
                            for (const x of d.scenes)
                              patch(x, {
                                exits: x.exits.filter((e) => e.to !== s.id),
                              });
                            if (d.entry === s.id)
                              patch(d, { entry: d.scenes[0].id });
                            commit();
                            select(d.entry);
                            closeScene();
                          },
                        });
                      }}
                    >
                      Delete scene
                    </button>
                    {[-1, 1].map((step) => (
                      <button
                        key={step}
                        className="scene-order"
                        aria-label={step < 0 ? "Earlier" : "Later"}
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
                  </>
                )}
                <button className="primary" onClick={closeScene}>
                  Done
                </button>
              </>
            }
          >
            {feedback}
            <div className={mapping ? "desk mapping" : "desk"}>
              <section>
                <TabPanel group={sceneGroup} name="Scene map" hidden={!mapping}>
                  {mapping && (
                    <SceneMap
                      initialPiece={scene.piece}
                      objectLibrary={{
                        adventureId: id,
                        library: view.library,
                        navigate: (library) =>
                          navigate(
                            { ...view, library },
                            !library ||
                              (!!view.library?.editing && !library.editing),
                          ),
                        artwork: background,
                        objects: d.customObjects ?? [],
                        save: (objects) => {
                          d.customObjects = objects;
                          commit();
                        },
                      }}
                      title={s.name}
                      history={edits}
                      key={s.id}
                      linkedDescription={(item) =>
                        d.things.find(
                          (thing) => thing.item && thing.id === item,
                        )?.description
                      }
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
                            <div className="piece-art-controls">
                              <span>Map image</span>
                              <ImageControls
                                label="Map object image"
                                asset={piece.image}
                                disabled={!!photos.pending}
                                upload={(file) =>
                                  photos.start(file, {
                                    kind: "piece",
                                    id: s.id,
                                    piece: piece.id,
                                  })
                                }
                                remove={() => {
                                  delete piece.image;
                                  commit();
                                }}
                              />
                            </div>
                            <div className="map-item-link">
                              <ThingPicker
                                itemsOnly
                                request={background}
                                label="Linked item"
                                value={link?.item ?? ""}
                                things={d.things}
                                onSelect={selectItem}
                                onEdit={
                                  reference && reference.itemId === link?.item
                                    ? undefined
                                    : (item) =>
                                        navigate({
                                          ...view,
                                          scene: { ...scene, piece: piece.id },
                                          linkedItem: item.id,
                                        })
                                }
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
                                        ? piece.hidden
                                          ? "The item and its image stay hidden on the map until this object is revealed. Players can then view the item but can’t take it."
                                          : "Players can see the item and its image. They can’t take it from the map."
                                        : link.mode === "collect"
                                          ? (piece.hidden
                                              ? "Players must wait until this object is revealed. "
                                              : "") +
                                            (piece.collect
                                              ? "The collection action controls pickup."
                                              : "Players can take the item directly. Add a collection action below for a check or trap.")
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
                                open={(kind) =>
                                  openReference(s.id, { kind, piece: piece.id })
                                }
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
                                images={(a, kind) =>
                                  actionImages(s, a, { piece: piece.id, kind })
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
                </TabPanel>
                <TabPanel
                  group={sceneGroup}
                  name="Scene details"
                  hidden={mapping}
                >
                  {!mapping && (
                    <>
                      <div className="scene-hero">
                        <ImageField
                          label="Scene image"
                          asset={s.image}
                          alt={s.name || "Scene image"}
                          disabled={!!photos.pending}
                          upload={(file) =>
                            photos.start(file, { kind: "scenes", id: s.id })
                          }
                          remove={() => {
                            delete s.image;
                            commit();
                          }}
                        />
                      </div>
                      {sceneFields(s)}
                      {!s.ending && (
                        <>
                          <SceneCards
                            open={(index) =>
                              openReference(s.id, { kind: "action", index })
                            }
                            kind="action"
                            entries={s.actions}
                            create={blankAction}
                            draft={d}
                            commit={commit}
                          />
                          <SceneCards
                            open={(index) =>
                              openReference(s.id, { kind: "route", index })
                            }
                            kind="route"
                            entries={s.exits}
                            create={blankRoute}
                            draft={d}
                            commit={commit}
                          />
                        </>
                      )}
                    </>
                  )}{" "}
                </TabPanel>
              </section>
            </div>
          </ModalLayout>
        </dialog>
      )}
      {replacing && (
        <ConfirmDialog
          danger
          title="Load the newer version?"
          confirm="Discard edits and load"
          onCancel={() => setReplacing(false)}
          onConfirm={() => {
            setReplacing(false);
            loadLatest();
          }}
        >
          Your edits since the last save will be lost. To keep them, cancel and
          choose Save a copy first.
        </ConfirmDialog>
      )}
      {s && detail && referenceEditor(s, detail.target)}
      {linked && (
        <ThingDialog
          key={linked.id}
          request={background}
          things={d.things}
          item
          entry={linked}
          submitLabel="Save changes"
          cancel={closeDetail}
          save={(fields) => {
            patch(linked, fields);
            commit();
            closeDetail();
          }}
        />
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
  request: BackgroundRequest;
  itemsOnly?: boolean;
  things: Draft["things"];
  onSelect: (id: string) => void;
  onEdit?: (item: Thing) => void;
  onCreate: (item: boolean, fields: ThingFields) => void;
}) {
  const [kind, setKind] = useState<"item" | "fact">();
  const linked = onEdit && things.find((t) => t.item && t.id === value);
  const full = things.length >= maxThings;
  return (
    <>
      {linked && (
        <button
          className="edit-linked-item"
          type="button"
          onClick={() => onEdit?.(linked)}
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
      {kind && (
        <ThingDialog
          request={request}
          things={things}
          item={kind !== "fact"}
          submitLabel="Add and select"
          cancel={() => setKind(undefined)}
          save={(fields) => {
            onCreate(kind === "item", fields);
            setKind(undefined);
          }}
        />
      )}
    </>
  );
}

type Thing = Draft["things"][number];

function UsageIcon({
  label,
  icon: Icon,
}: {
  label: string;
  icon: typeof GiftIcon;
}) {
  const tip = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  function hide() {
    tip.current?.hidePopover?.();
  }
  useHintDismiss(open, hide);
  return (
    <span
      className="usage-icon"
      role="img"
      aria-label={label}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch" && tip.current)
          showHint(tip.current, event.currentTarget.getBoundingClientRect());
      }}
      onPointerLeave={hide}
      onPointerDown={hide}
    >
      <Icon size={17} weight="fill" aria-hidden="true" />
      <span aria-hidden="true" className="usage-label">
        {label}
      </span>
      <span
        ref={tip}
        popover="auto"
        role="tooltip"
        className="map-action-tip"
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        {label}
      </span>
    </span>
  );
}

function UsageSummary({ uses = [] }: { uses?: ThingUse[] }) {
  if (!uses.length) return <span>Not used yet</span>;
  const scenes = Map.groupBy(uses, (use) => use.sceneId);
  const visible = [...scenes.values()].slice(0, 2);
  return (
    <span className="thing-usage">
      {visible.map((group) => (
        <span key={group[0].sceneId} className="thing-scene">
          <b>Scene · {group[0].scene}</b>
          {group.slice(0, 2).map(({ role, source, objects }, i) => {
            const text = objects
              ? source + " (via " + objects.map((o) => o.name).join(", ") + ")"
              : source;
            const icon =
              role === "Given on success"
                ? GiftIcon
                : role === "Shown on map"
                  ? MapPinIcon
                  : undefined;
            return (
              <span className="thing-use" key={i}>
                {icon ? (
                  <>
                    <UsageIcon label={role} icon={icon} />
                    <span>{text}</span>
                  </>
                ) : (
                  <span>
                    {role} · {text}
                  </span>
                )}
              </span>
            );
          })}
          {group.length > 2 && <span>+{group.length - 2} more</span>}
        </span>
      ))}
      {scenes.size > visible.length && (
        <span>
          +{scenes.size - visible.length} more{" "}
          {scenes.size - visible.length === 1 ? "scene" : "scenes"}
        </span>
      )}
    </span>
  );
}

function ThingLibrary({
  editor,
  setEditor,
  openReference,
  draft,
  request,
  save,
  remove,
}: {
  draft: Draft;
  request: BackgroundRequest;
  openReference: OpenReference;
  editor?: ThingEditor;
  setEditor: (editor?: ThingEditor) => void;
  save: (item: boolean, fields: ThingFields, entry?: Thing) => void;
  remove: (entry: Thing) => void;
}) {
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");

  const { things } = draft;
  const entry = things.find((t) => t.id === editor?.id);
  const query = search.trim().toLowerCase();
  function matches({ name, description }: ThingFields) {
    return (
      name.toLowerCase().includes(query) ||
      description?.toLowerCase().includes(query)
    );
  }
  const results = things.filter(
    (t) =>
      (filter === "All" || filter === (t.item ? "Items" : "Facts")) &&
      matches(t),
  );
  const full = things.length >= maxThings;
  const usage = thingUsage(draft);
  return (
    <>
      <h1>Items & Facts</h1>
      <p>
        Actions can give an item or make a fact true to unlock later choices.
      </p>
      <div className="thing-tools">
        <Field
          label="Search names and descriptions"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label>
          Type
          <Dropdown
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option>All</option>
            <option>Items</option>
            <option>Facts</option>
          </Dropdown>
        </label>
        {["item", "fact"].map((kind) => (
          <button
            key={kind}
            disabled={full}
            aria-haspopup="dialog"
            onClick={() => setEditor({ item: kind === "item" })}
          >
            Add {kind}
          </button>
        ))}
      </div>
      {full && <p>Item and fact limit reached.</p>}
      <div className="entry-cards thing-cards">
        {results.map((t) => (
          <EntryCard
            key={t.id}
            footer={<UsageSummary uses={usage.get(t.id)} />}
            title={t.name || (t.item ? "Unnamed item" : "Unnamed fact")}
            symbol={
              t.item ? (
                t.image ? (
                  <AdventureImage asset={t.image} alt="" className="item-art" />
                ) : (
                  <PackageIcon aria-hidden="true" />
                )
              ) : (
                <FlagIcon aria-hidden="true" />
              )
            }
            onClick={() => setEditor({ item: t.item, id: t.id })}
          >
            <span className="entry-roll">{t.item ? "Item" : "Fact"}</span>
            {t.item && t.description && (
              <span className="thing-description">{t.description}</span>
            )}
          </EntryCard>
        ))}
      </div>
      {!results.length && (
        <p role="status">
          {!things.length
            ? "No items or facts yet."
            : "No matches. Try another search or type."}
        </p>
      )}
      {editor && (!editor.id || entry) && (
        <ThingDialog
          key={editor.id ?? String(editor.item)}
          item={editor.item}
          entry={entry}
          request={request}
          things={things}
          submitLabel={
            entry ? "Save changes" : editor.item ? "Add item" : "Add fact"
          }
          cancel={() => setEditor(undefined)}
          uses={entry && usage.get(entry.id)}
          openReference={entry ? openReference : undefined}
          remove={
            entry
              ? () => {
                  remove(entry);
                  setEditor(undefined);
                }
              : undefined
          }
          save={(fields) => {
            save(editor.item, fields, entry);
            if (!entry && filter !== "All")
              setFilter(editor.item ? "Items" : "Facts");
            if (!matches(fields)) setSearch("");
            setEditor(undefined);
          }}
        />
      )}
    </>
  );
}

function ThingReferences({
  uses,
  open,
}: {
  uses: ThingUse[];
  open: OpenReference;
}) {
  return (
    <div className="thing-references">
      <h3>Where used ({uses.length})</h3>
      <p>Changes in linked editors save automatically.</p>
      {[...Map.groupBy(uses, (u) => u.sceneId)].map(([sceneId, group]) => {
        function link(label: string, target: ReferenceTarget) {
          return (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => open(sceneId, target)}
            >
              {label}
            </button>
          );
        }
        return (
          <div className="reference-scene" key={sceneId}>
            <h4>Scene · {link(group[0].scene, { kind: "scene" })}</h4>
            <ul>
              {group.map(({ source, role, target, objects }, i) => (
                <li key={i}>
                  <span>{role}</span>
                  {link(source, target)}
                  {objects?.map((o) => (
                    <div key={o.id}>
                      via {link(o.name, { kind: "piece", piece: o.id })}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function ThingDialog({
  request,
  things,
  item,
  entry,
  submitLabel,
  cancel,
  save,
  remove,
  uses = [],
  openReference,
}: {
  request: BackgroundRequest;
  things: Thing[];
  item: boolean;
  entry?: Thing;
  submitLabel: string;
  cancel: () => void;
  save: (fields: ThingFields) => void;
  remove?: () => void;
  uses?: ThingUse[];
  openReference?: OpenReference;
}) {
  const [name, setName] = useState(entry?.name ?? "");
  const [details, setDetails] = useState<ItemDescription>({
    description: entry?.description,
    gmDescription: entry?.gmDescription,
  });
  const [image, setImage] = useState(entry?.image);
  const photo = useImageUpload(request, (_: void, id) => setImage(id));
  const [discarding, setDiscarding] = useState(false);
  const changed =
    name !== (entry?.name ?? "") ||
    image !== entry?.image ||
    (details.description ?? "") !== (entry?.description ?? "") ||
    (details.gmDescription ?? "") !== (entry?.gmDescription ?? "") ||
    !!photo.pending;
  useEffect(() => {
    if (!changed) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);
  function dismiss() {
    if (changed) setDiscarding(true);
    else cancel();
  }
  const kind = item ? "item" : "fact";
  const title = (entry ? "Edit " : "Add ") + kind;
  const error = name.trim()
    ? thingNameError(
        thingKey(name),
        things.filter((t) => t.id !== entry?.id).map((t) => thingKey(t.name)),
      )
    : undefined;
  const disabled =
    !name.trim() ||
    !!error ||
    (!entry && things.length >= maxThings) ||
    !!photo.pending;
  return (
    <dialog
      className={
        openReference && uses.length
          ? "thing-dialog with-references"
          : item && entry
            ? "thing-dialog edit-item"
            : "thing-dialog"
      }
      aria-label={title}
      ref={showDialog}
      onKeyDown={escapeDialog(dismiss)}
      onCancel={(event) => {
        // A dismissed file picker also sends a cancel event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        dismiss();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (disabled) return;
          save(
            item
              ? { name: name.trim(), image, ...details }
              : { name: name.trim() },
          );
        }}
      >
        <ModalLayout
          heading={<h2>{title}</h2>}
          actions={
            <>
              {remove && (
                <button
                  type="button"
                  className="danger"
                  disabled={uses.length > 0 || !!photo.pending}
                  onClick={remove}
                >
                  Remove {kind}
                </button>
              )}
              <button type="button" onClick={dismiss}>
                Cancel
              </button>
              <button className="primary" type="submit" disabled={disabled}>
                {submitLabel}
              </button>
            </>
          }
        >
          <div className="thing-fields">
            {item && (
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
            {entry && (
              <p className="map-hint">
                {uses.length
                  ? "Clear all references before removing this " + kind + "."
                  : "Changes apply everywhere this " +
                    kind +
                    " is used in the adventure."}
              </p>
            )}
            <Field
              label={kind === "fact" ? "Fact name" : "Item name"}
              name="thingName"
              required
              maxLength={1800}
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={error || undefined}
            />
            {item && (
              <ItemDescriptionFields
                value={details}
                change={(changes) => setDetails({ ...details, ...changes })}
              />
            )}
          </div>
          {openReference && uses.length > 0 && (
            <ThingReferences uses={uses} open={openReference} />
          )}
        </ModalLayout>
      </form>
      {discarding && (
        <ConfirmDialog
          danger
          title="Discard your changes?"
          confirm="Discard changes"
          cancel="Keep editing"
          onConfirm={cancel}
          onCancel={() => setDiscarding(false)}
        >
          {entry
            ? "Your edits to this " + kind + " haven’t been saved."
            : "This " + kind + " hasn’t been added yet."}
        </ConfirmDialog>
      )}
    </dialog>
  );
}

// Adding an entry saves a blank one, so closing it unchanged leaves clutter.
function untouched(entry: SceneAction | SceneRoute) {
  const blank = "ability" in entry ? blankAction() : blankRoute();
  return JSON.stringify(entry) === JSON.stringify(blank);
}
// Whether the last recorded change added one action or route to a scene.
function justAdded(history: Draft[], sceneId: string) {
  const count = (draft?: Draft) => {
    const scene = draft?.scenes.find((s) => s.id === sceneId);
    return scene && scene.actions.length + scene.exits.length;
  };
  return count(history.at(-2)) === count(history.at(-1))! - 1;
}

function blankRoute(): SceneRoute {
  return { label: "", to: "", when: "" };
}

type SceneAction = SceneDraft["actions"][number];

type SceneRoute = SceneDraft["exits"][number];

function SceneCards<T extends SceneAction | SceneRoute>({
  kind,
  open,
  entries,
  create,
  draft,
  commit,
}: {
  kind: "action" | "route";
  open: (index: number) => void;
  entries: T[];
  create: () => T;
  draft: Draft;
  commit: () => void;
}) {
  const names = new Map(draft.things.map((t) => [t.id, t.name || "Unnamed"]));
  return (
    <>
      <div className="entry-heading">
        <h2>{kind === "action" ? "Actions" : "Routes"}</h2>
        <button
          data-add-entry={kind}
          disabled={entries.length >= (kind === "action" ? 50 : 100)}
          aria-haspopup="dialog"
          onClick={() => {
            open(entries.length);
            entries.push(create());
            commit();
          }}
        >
          ＋ Add {kind}
        </button>
      </div>
      <div className="entry-cards">
        {entries.map((a, i) => (
          <EntryCard
            key={i}
            onClick={() => open(i)}
            symbol={
              "to" in a ? <RouteGlyph /> : <ActionGlyph glyph={a.glyph} />
            }
            title={a.label.trim() || "Untitled " + kind}
          >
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
          </EntryCard>
        ))}
      </div>
    </>
  );
}

function SceneEntry({
  current,
  feedback,
  status,
  uploading,
  close,
  remove,
  commit,
  images,
  children,
}: {
  current: SceneAction | SceneRoute;
  feedback: ReactNode;
  status: string;
  uploading?: boolean;
  close: () => void;
  remove: () => void;
  commit: () => void;
  images: ReactNode;
  children: ReactNode;
}) {
  const kind = "ability" in current ? "action" : "route";
  return (
    <EntryDialog
      kind={kind}
      heading={kind === "route" && <RouteGlyph />}
      close={close}
      status={status}
      disabled={uploading}
      remove={remove}
    >
      {feedback}
      {children}
      {"ability" in current ? (
        <fieldset className="glyph-picker">
          <legend>Action icon · {current.glyph || "hand (default)"}</legend>
          <div>
            {actionGlyph.options.map((glyph) => {
              const title =
                glyph === "hand"
                  ? "Hand (default)"
                  : glyph[0].toUpperCase() + glyph.slice(1);
              return (
                <IconButton
                  key={glyph}
                  label={title}
                  className="glyph-option"
                  aria-pressed={(current.glyph ?? "hand") === glyph}
                  onClick={() => {
                    if (glyph === (current.glyph ?? "hand")) return;
                    current.glyph = glyph === "hand" ? undefined : glyph;
                    commit();
                  }}
                >
                  <ActionGlyph glyph={glyph} />
                </IconButton>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      {images}
    </EntryDialog>
  );
}
