import { customGlyph, layout, sceneMap, glyphAt, paint } from "./maps";
import { z } from "zod";
import { regions } from "./fog";
import { actionDraft } from "./action";
import { id, itemDescription } from "./game";
const text = z.string().max(1800);
const ref = z.union([id, z.literal("")]);
const scene = z.strictObject({
  image: z.uuid().optional(),
  storyPosition: z
    .strictObject({
      x: z.int().min(80).max(2400),
      y: z.int().min(40).max(4800),
    })
    .optional(),
  // Older Workshop drafts had wide doors. Keep the original anchor cell.
  // Pinned campaign packages bypass this draft-only normalization.
  sceneMap: sceneMap
    .transform((map) => {
      for (const piece of map.pieces)
        if (piece.sprite === "Door") piece.w = piece.h = 1;
      return map;
    })
    .optional(),
  id,
  name: text,
  read: text,
  goal: text,
  secret: text,
  clue: text,
  ending: z.boolean(),
  foe: z.string().max(100).optional(),
  actions: z.array(actionDraft).max(50),
  exits: z.array(z.strictObject({ label: text, to: ref, when: ref })).max(100),
});
export const maxThings = 100;
export const maxMapBytes = 4 * 1024 * 1024;
const customObject = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(90),
  symbol: customGlyph,
  image: z.uuid().optional(),
});
export type CustomObject = z.infer<typeof customObject>;
export const draft = z.strictObject({
  customObjects: z
    .array(customObject)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Duplicate custom object ID",
    )
    .optional(),
  regions: regions.optional(),
  storyBackground: z.uuid().optional(),
  title: text,
  intro: text,
  background: text,
  entry: id,
  scenes: z.array(scene).min(1).max(100),
  things: z
    .array(
      z
        .strictObject({
          id,
          name: text,
          item: z.boolean(),
          ...itemDescription.shape,
          image: z.uuid().optional(),
        })
        .refine(
          (t) => t.item || (!t.image && !t.description && !t.gmDescription),
        ),
    )
    .max(maxThings),
});
export type Draft = z.infer<typeof draft>;

// Only seed older drafts once. An empty library can mean the author deleted every entry.
export function withObjectLibrary(draft: Draft): Draft {
  if (draft.customObjects) return draft;
  const objects = new Map<string, CustomObject>();
  for (const scene of draft.scenes) {
    for (const piece of scene.sceneMap?.pieces ?? []) {
      if (piece.sprite !== "Custom" || !piece.symbol) continue;
      const { symbol, image } = piece;
      const name = piece.name.trim() || "Custom object";
      const key = JSON.stringify([name, symbol, image]);
      if (!objects.has(key))
        objects.set(key, { id: crypto.randomUUID(), name, symbol, image });
    }
  }
  return { ...draft, customObjects: [...objects.values()] };
}
export type SceneDraft = Draft["scenes"][number];
// Separate authored blocks so a list or quote cannot absorb the next field.
export function narration(d: Draft, scene?: SceneDraft) {
  return [!scene || scene.id === d.entry ? d.intro : "", scene?.read]
    .filter(Boolean)
    .join("\n\n");
}
export function thingKey(name: string) {
  return name.trim().replace(/\s+/g, "_");
}

export function thingNameError(key: string, existing: Iterable<string>) {
  if (!/^[a-z][a-z0-9_-]{0,63}$/i.test(key))
    return "Start with a letter and use up to 64 letters, digits, spaces, hyphens or underscores.";
  if (key === "always" || key.startsWith("result_") || key in Object.prototype)
    return "This name is reserved. Choose another name.";
  if (Array.from(existing).includes(key))
    return "An item or fact already uses this name.";
}

export function blankScene(name = ""): SceneDraft {
  return {
    sceneMap: layout(),
    id: "s" + crypto.randomUUID(),
    name,
    read: "",
    goal: "",
    secret: "",
    clue: "",
    ending: false,
    actions: [],
    exits: [],
  };
}
export function blankAction(): SceneDraft["actions"][number] {
  return {
    label: "",
    when: "",
    skill: "Perception",
    ability: "",
    dc: 12,
    success: "",
    failure: "",
    effect: "",
    loss: "",
  };
}
export function createDraft(sample = false): Draft {
  const first = blankScene("Opening"),
    last = blankScene("Dawn");
  const d: Draft = {
    title: "Untitled adventure",
    intro: "",
    background: "",
    entry: first.id,
    scenes: [first],
    things: [],
  };
  if (sample) {
    d.title = "The Last Beacon";
    first.name = "The lighthouse";
    first.read = "A ship drifts toward the rocks. The beacon has gone dark.";
    first.secret = "The old keeper left a spare lens beneath the stairs.";
    first.clue = "A flash of glass catches your eye.";
    d.things.push({ id: "lens", name: "Spare lens", item: true });
    first.actions.push({
      ...blankAction(),
      label: "Search the stairs",
      effect: "lens",
      success: "You find a spare lens.",
    });
    const fallback = blankScene("Torchlight");
    first.sceneMap = layout(1);
    first.sceneMap.pieces[2].sprite = "Lamp";
    first.sceneMap.pieces[2].name = "Beacon";
    first.sceneMap.pieces.push({
      ...glyphAt("Chest", 16, 11, "gLens"),
      hidden: true,
      name: "Spare lens",
    });
    for (const scene of [last, fallback]) {
      const map = layout();
      scene.sceneMap = map;
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 20; x++) paint(map.ground, x, y, y === 9 ? 5 : 4);
      map.pieces.push(
        glyphAt("Boat", scene === last ? 13 : 3, 3, "gShip", 4, 3),
        glyphAt(scene === last ? "Lamp" : "Fire", 9, 9, "gLight", 2, 2),
      );
    }
    fallback.ending = true;
    fallback.read =
      "The crew sees your torch and drops anchor to wait out the fog.";
    first.exits.push(
      { label: "Light the beacon", when: "lens", to: last.id },
      { label: "Signal with a torch", when: "", to: fallback.id },
    );
    last.ending = true;
    last.read = "The ship turns toward safe waters as the sun rises.";
    d.scenes.push(last, fallback);
  }
  return d;
}
