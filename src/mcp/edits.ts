import { z } from "zod";
import {
  blankAction,
  blankScene,
  withObjectLibrary,
  draft,
  type Draft,
} from "../contracts/adventure";
import { actionDraft } from "../contracts/action";
import { id, itemDescription } from "../contracts/game";
import { point, regions } from "../contracts/fog";
import {
  layout,
  layouts,
  glyph,
  glyphAt,
  paint,
  sceneMap,
  terrain,
  structures,
  footprint,
  oriented,
  resizedFootprint,
} from "../contracts/maps";

const text = z.string().max(1800),
  scene = { scene: id },
  index = z.int().nonnegative(),
  at = index.optional();
const xy = { x: z.int().min(0).max(59), y: z.int().min(0).max(59) };
const stroke = z.strictObject({
  ...xy,
  end: z.strictObject(xy).optional(),
  filled: z.boolean().optional(),
  tile: z.enum([...terrain, ...structures]),
});
const action = actionDraft
  .omit({ beforeImage: true, successImage: true, failureImage: true })
  .partial();
const thing = { key: id, name: text.optional() };
export const mapEdits = [
  z.strictObject({
    op: z.literal("configure_scene_map"),
    ...scene,
    resetTo: z.enum(layouts).optional(),
    width: sceneMap.shape.width.optional(),
    height: sceneMap.shape.height.optional(),
    starts: sceneMap.shape.starts.optional(),
  }),
  z.strictObject({
    op: z.literal("paint_map"),
    ...scene,
    strokes: z.array(stroke).min(1).max(256),
  }),
  z.strictObject({
    op: z.literal("upsert_map_piece"),
    ...scene,
    piece: glyph.shape.id,
    changes: z
      .strictObject(glyph.shape)
      .omit({ id: true, image: true })
      .partial()
      .extend({
        link: glyph.shape.link.nullable(),
        inspect: glyph.shape.inspect.nullable(),
        collect: glyph.shape.collect.nullable(),
      }),
  }),
] as const;
export const edits = [
  z.strictObject({
    op: z.literal("update_adventure"),
    title: text.optional(),
    intro: text.optional(),
    background: text.optional(),
    entry: id.optional(),
  }),
  z.strictObject({
    op: z.literal("upsert_scene"),
    ...scene,
    name: text.optional(),
    read: text.optional(),
    goal: text.optional(),
    secret: text.optional(),
    clue: text.optional(),
    ending: z.boolean().optional(),
    foe: z.string().max(100).optional(),
  }),
  z.strictObject({
    op: z.literal("upsert_item"),
    ...thing,
    ...itemDescription.shape,
  }),
  z.strictObject({ op: z.literal("upsert_fact"), ...thing }),
  z.strictObject({
    op: z.literal("upsert_action"),
    ...scene,
    index: at,
    changes: action,
  }),
  z.strictObject({
    op: z.literal("upsert_route"),
    ...scene,
    index: at,
    label: text.optional(),
    to: id.optional(),
    when: z.union([id, z.literal("")]).optional(),
  }),
  z.strictObject({
    op: z.literal("update_story_map"),
    positions: z.array(z.strictObject({ ...scene, ...point.shape })).max(100),
  }),
  z.strictObject({
    op: z.literal("upsert_fog_region"),
    index: at,
    region: regions.element,
  }),
  ...mapEdits,
  z.strictObject({
    op: z.literal("save_custom_object"),
    ...scene,
    piece: glyph.shape.id,
  }),
  z.strictObject({
    op: z.literal("remove_element"),
    kind: z.enum(["scene", "thing", "piece", "action", "route", "region"]),
    scene: id.optional(),
    key: id.optional(),
    index: at,
  }),
  z.strictObject({
    op: z.literal("attach_artwork"),
    slot: z.enum([
      "storyBackground",
      "piece",
      "scene",
      "item",
      "beforeImage",
      "successImage",
      "failureImage",
    ]),
    asset: z.uuid().nullable(),
    scene: id.optional(),
    item: id.optional(),
    index: at,
    piece: id.optional(),
    interaction: z.enum(["inspect", "collect"]).optional(),
  }),
] as const;
export const operation = z.discriminatedUnion("op", edits);
export type Edit = z.infer<typeof operation>;
export class Problem extends Error {}
export function need<T>(v: T | undefined | null, label: string): T {
  if (v == null) throw new Problem("Missing or unknown " + label);
  return v;
}
export function findScene(d: Draft, key?: string) {
  return need(
    d.scenes.find((s) => s.id === key),
    "scene " + key,
  );
}
function cut<T>(a: T[], n?: number) {
  if (n === undefined || n < 0 || !a[n])
    throw new Problem("Unknown element or index");
  a.splice(n, 1);
}
function change<T>(a: T[], n: number | undefined, value: T) {
  if (n === undefined) a.push(value);
  else {
    need(a[n], "index");
    a[n] = value;
  }
  return n ?? a.length - 1;
}
function withoutOp<T extends { op: string }>(input: T) {
  const fields: Partial<T> = { ...input };
  delete fields.op;
  return fields;
}
function step(d: Draft, e: Edit) {
  const scene = (key?: string) => findScene(d, key);
  switch (e.op) {
    case "save_custom_object": {
      const piece = need(
        scene(e.scene).sceneMap?.pieces.find((p) => p.id === e.piece),
        "map object",
      );
      if (piece.sprite !== "Custom" || !piece.symbol)
        throw new Problem("Choose a custom map object");
      const { symbol, image } = piece;
      const name = piece.name.trim() || "Custom object";
      const library = (d.customObjects ??= withObjectLibrary(d).customObjects!);
      if (
        !library.some(
          (o) => o.name === name && o.symbol === symbol && o.image === image,
        )
      )
        library.push({ id: crypto.randomUUID(), name, symbol, image });
      return e.piece;
    }
    case "update_adventure": {
      const { op, ...fields } = e;
      Object.assign(d, fields);
      return op;
    }
    case "upsert_scene": {
      const { scene: key, ...fields } = e;
      let s = d.scenes.find((s) => s.id === key);
      if (!s) {
        s = { ...blankScene(), id: key };
        d.scenes.push(s);
      }
      Object.assign(s, withoutOp(fields));
      return key;
    }
    case "upsert_fact":
    case "upsert_item": {
      const { op, key, ...fields } = e;
      const item = op === "upsert_item";
      let t = d.things.find((t) => t.id === key);
      if (!t) {
        t = { id: key, item, name: key };
        d.things.push(t);
      }
      if (t.item !== item)
        throw new Problem("Item and fact keys must be unique");
      Object.assign(t, fields);
      return key;
    }
    case "upsert_action": {
      const list = scene(e.scene).actions;
      const old =
        e.index === undefined ? blankAction() : need(list[e.index], "action");
      const a = { ...old, ...e.changes };
      for (const k of ["onSuccess", "onFailure"] as const)
        if (e.changes[k]) a[k] = { ...old[k], ...e.changes[k] };
      return change(list, e.index, a);
    }
    case "upsert_route": {
      const { scene: key, index, ...fields } = e;
      const list = scene(key).exits;
      return change(list, index, {
        ...(index === undefined
          ? { label: "", to: "", when: "" }
          : list[index]),
        ...withoutOp(fields),
      });
    }
    case "update_story_map":
      for (const { scene: key, ...p } of e.positions)
        scene(key).storyPosition = p;
      return e.positions.map((p) => p.scene);
    case "upsert_fog_region":
      return change((d.regions ??= []), e.index, e.region);
    case "remove_element": {
      if (e.kind === "region") cut(d.regions ?? [], e.index);
      else if (e.kind === "thing")
        cut(
          d.things,
          d.things.findIndex((t) => t.id === e.key),
        );
      else if (e.kind === "scene")
        cut(d.scenes, d.scenes.indexOf(scene(e.scene)));
      else {
        const s = scene(e.scene);
        if (e.kind === "piece") {
          const list = s.sceneMap?.pieces ?? [];
          cut(
            list,
            list.findIndex((p) => p.id === e.key),
          );
        } else if (e.kind === "action") cut(s.actions, e.index);
        else cut(s.exits, e.index);
      }
      return e.key ?? e.index ?? e.scene;
    }
    case "attach_artwork": {
      const asset = e.asset ?? undefined;
      if (e.slot === "storyBackground") d.storyBackground = asset;
      else if (e.slot === "item")
        need(
          d.things.find((t) => t.item && t.id === e.item),
          "item",
        ).image = asset;
      else {
        const s = scene(e.scene);
        if (e.slot === "scene") s.image = asset;
        else if (e.slot === "piece")
          need(
            s.sceneMap?.pieces.find((p) => p.id === e.piece),
            "piece",
          ).image = asset;
        else {
          const a = e.piece
            ? need(
                s.sceneMap?.pieces.find((p) => p.id === e.piece),
                "piece",
              )[need(e.interaction, "interaction")]
            : s.actions[need(e.index, "index")];
          need(a, "action")[e.slot] = asset;
        }
      }
      return e.asset;
    }
    default: {
      const s = scene(e.scene);
      const m = (s.sceneMap ??= layout());
      if (e.op === "configure_scene_map") {
        if (e.resetTo) Object.assign(m, layout(layouts.indexOf(e.resetTo)));
        m.width = e.width ?? m.width;
        m.height = e.height ?? m.height;
        for (const layer of ["ground", "build"] as const)
          m[layer] = Array.from({ length: m.height }, (_, i) =>
            (m[layer][i] ?? "").slice(0, m.width).padEnd(m.width, "0"),
          );
        m.starts =
          e.starts ??
          m.starts.map((p) => ({
            x: Math.min(p.x, m.width - 1),
            y: Math.min(p.y, m.height - 1),
          }));
      } else if (e.op === "paint_map") {
        for (const p of e.strokes) {
          const q = p.end ?? p;
          if (Math.max(p.x, q.x) >= m.width || Math.max(p.y, q.y) >= m.height)
            throw new Problem("Paint outside map");
          const t = terrain.findIndex((t) => t === p.tile);
          const put = (x: number, y: number) =>
            paint(
              t < 0 ? m.build : m.ground,
              x,
              y,
              t < 0 ? structures.findIndex((s) => s === p.tile) : t,
            );
          const dx = q.x - p.x,
            dy = q.y - p.y,
            n = Math.max(1, Math.abs(dx), Math.abs(dy));
          if (p.filled) {
            for (let x = Math.min(p.x, q.x); x <= Math.max(p.x, q.x); x++)
              for (let y = Math.min(p.y, q.y); y <= Math.max(p.y, q.y); y++)
                put(x, y);
          } else
            for (let i = 0; i <= n; i++)
              put(
                Math.round(p.x + (i * dx) / n),
                Math.round(p.y + (i * dy) / n),
              );
        }
      } else {
        const c = e.changes;
        let piece = m.pieces.find((p) => p.id === e.piece);
        if (!piece) {
          piece = glyphAt(
            need(c.sprite, "sprite"),
            need(c.x, "x"),
            need(c.y, "y"),
            e.piece,
          );
          m.pieces.push(piece);
        }
        if (c.sprite) {
          if (c.sprite !== "Custom") delete piece.symbol;
          const [w, h] = footprint(c.sprite);
          Object.assign(
            piece,
            oriented({ w, h, rotation: 0 }, c.rotation ?? piece.rotation),
          );
        } else if (c.rotation !== undefined)
          Object.assign(piece, oriented(piece, c.rotation));
        const sprite = c.sprite ?? piece.sprite;
        for (const axis of ["w", "h"] as const) {
          if (c[axis] === undefined || c[axis] === piece[axis]) continue;
          const size = resizedFootprint(
            { sprite, rotation: piece.rotation },
            axis,
            c[axis],
          );
          if (!size) throw new Problem("This sprite has a fixed footprint");
          if (
            size.w &&
            size.h &&
            ((c.w && size.w !== c.w) || (c.h && size.h !== c.h))
          )
            throw new Problem(
              "Preserve sprite proportions or supply just one dimension",
            );
          Object.assign(piece, size);
        }
        Object.assign(piece, c);
        for (const k of ["inspect", "collect", "link"] as const)
          if (c[k] === null) delete piece[k];
        return e.piece;
      }
      return e.scene;
    }
  }
}

export function references(d: Draft) {
  const missing = new Set<string>();
  const scenes = new Set(d.scenes.map((s) => s.id)),
    things = new Map(d.things.map((t) => [t.id, t]));
  const check = (key: string | undefined, where: string, item = false) => {
    if (key && (!things.has(key) || (item && !things.get(key)?.item)))
      missing.add(where + " needs " + (item ? "item " : "item or fact ") + key);
  };
  if (!scenes.has(d.entry)) missing.add("Missing entry " + d.entry);
  for (const r of d.regions ?? [])
    for (const key of r.scenes)
      if (!scenes.has(key))
        missing.add("Region " + r.name + " needs scene " + key);
  for (const s of d.scenes) {
    const pieces = s.sceneMap?.pieces ?? [];
    for (const p of pieces) check(p.link?.item, s.id, true);
    for (const r of s.exits) {
      check(r.when, s.id);
      if (r.to && !scenes.has(r.to)) missing.add(s.id + " needs scene " + r.to);
    }
    for (const a of [
      ...s.actions,
      ...pieces.flatMap((p) => [p.inspect, p.collect]),
    ]) {
      if (!a) continue;
      for (const k of [a.when, a.effect, a.loss]) check(k, s.id);
      for (const x of [a.onSuccess, a.onFailure]) {
        check(x?.spend, s.id, true);
        if (x?.reveal && !pieces.some((p) => p.id === x.reveal))
          missing.add(s.id + " needs piece " + x.reveal);
      }
    }
  }
  return missing;
}
export function applyEdits(source: Draft, ops: Edit[]) {
  const copy = structuredClone(source);
  const changes = ops.map((e) => ({ operation: e.op, target: step(copy, e) }));
  const result = draft.parse(copy);
  const before = references(source);
  for (const message of references(result))
    if (!before.has(message)) throw new Problem(message);
  return { draft: result, changes };
}
