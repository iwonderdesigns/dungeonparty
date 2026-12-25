import type { Draft } from "../../contracts/adventure";
import type { ReferenceTarget } from "./thing-usage";

export const adventureTabs = [
  "Overview",
  "Story Map",
  "Items & Facts",
] as const;
type Tab = (typeof adventureTabs)[number];
export type ThingEditor = { item: boolean; id?: string };
export type EditorView = {
  tab: Tab;
  thing?: ThingEditor;
  scene?: { id: string; map?: boolean; piece?: string };
  detail?: { sceneId: string; target: ReferenceTarget };
  linkedItem?: string;
  library?: { editing?: string };
};

// Resolve only a contiguous, valid stack against the authorized draft.
export function editorView(
  params: Pick<URLSearchParams, "get">,
  draft: Draft,
): EditorView {
  const tab = params.get("tab");
  const view: EditorView = {
    tab:
      tab === "items"
        ? "Items & Facts"
        : tab === "map"
          ? "Story Map"
          : "Overview",
  };
  let level = 1;
  function next() {
    return params.get("modal" + level++)?.split("|") ?? [];
  }
  if (view.tab === "Overview") return view;
  if (view.tab === "Items & Facts") {
    const [kind, id, extra] = next();
    if (kind === "additem" || kind === "addfact") {
      if (id === undefined) view.thing = { item: kind === "additem" };
      return view;
    }
    const thing = draft.things.find((t) => t.id === id);
    if (
      !thing ||
      extra !== undefined ||
      kind !== (thing.item ? "edititem" : "editfact")
    )
      return view;
    view.thing = { item: thing.item, id };
  }
  let parts = next();
  const scene = draft.scenes.find((s) => s.id === parts[1]);
  if (!scene) return view;
  const sceneId = scene.id;
  const piece = (id: string) => scene.sceneMap?.pieces.find((p) => p.id === id);
  if (parts[0] === "editscene") {
    const map = parts[2] === "map";
    if (parts.length !== 2 && (!map || parts.length > 4)) return view;
    // Deleting a selected object should leave its scene map open.
    view.scene = { id: sceneId, map, piece: piece(parts[3])?.id };
    parts = next();
    if (view.scene.map && parts.length === 1 && parts[0] === "objects") {
      view.library = {};
      const [kind, id, extra] = next();
      if (kind === "addobject" && id === undefined)
        view.library.editing = "new";
      if (
        kind === "editobject" &&
        extra === undefined &&
        draft.customObjects?.some((o) => o.id === id)
      )
        view.library.editing = id;
      return view;
    }
    if (
      parts[0] === "edititem" &&
      parts.length === 2 &&
      view.scene.map &&
      view.scene.piece &&
      piece(view.scene.piece)?.link?.item === parts[1] &&
      parts[1] !== view.thing?.id &&
      draft.things.some((t) => t.item && t.id === parts[1])
    ) {
      view.linkedItem = parts[1];
      return view;
    }
  }
  const [kind, id, value] = parts;
  if (parts.length !== 3 || id !== sceneId) return view;
  if (kind === "editaction" || kind === "editroute") {
    if (view.scene && (view.scene.map || scene.ending)) return view;
    const index = Number(value);
    if (
      !/^(0|[1-9]\d*)$/.test(value) ||
      !(kind === "editaction" ? scene.actions : scene.exits)[index]
    )
      return view;
    view.detail = {
      sceneId,
      target: { kind: kind === "editaction" ? "action" : "route", index },
    };
  } else if (kind === "editinspect" || kind === "editcollect") {
    const action = kind === "editinspect" ? "inspect" : "collect";
    if (view.scene && (!view.scene.map || scene.ending)) return view;
    if (piece(value)?.[action]) {
      view.detail = { sceneId, target: { kind: action, piece: value } };
      if (view.scene) view.scene.piece = value;
    }
  }
  return view;
}

export function editorURL(url: URL, view: EditorView) {
  const params = url.searchParams;
  for (const key of [...params.keys()])
    if (/^modal\d+$/.test(key)) params.delete(key);
  if (view.tab === "Overview") params.delete("tab");
  else params.set("tab", view.tab === "Story Map" ? "map" : "items");
  let level = 1;
  function push(...parts: (string | number)[]) {
    params.set("modal" + level++, parts.join("|"));
  }
  const { thing, scene, detail, linkedItem } = view;
  if (thing) {
    const kind = thing.item ? "item" : "fact";
    if (thing.id) push("edit" + kind, thing.id);
    else push("add" + kind);
  }
  if (scene)
    push(
      "editscene",
      scene.id,
      ...(scene.map ? ["map", ...(scene.piece ? [scene.piece] : [])] : []),
    );
  if (detail) {
    const { target, sceneId } = detail;
    if ("index" in target) push("edit" + target.kind, sceneId, target.index);
    else if ("piece" in target)
      push("edit" + target.kind, sceneId, target.piece);
  }
  if (view.library) {
    push("objects");
    const { editing } = view.library;
    if (editing === "new") push("addobject");
    else if (editing) push("editobject", editing);
  }
  if (linkedItem) push("edititem", linkedItem);
  return url;
}
