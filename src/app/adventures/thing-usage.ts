import type { Draft, SceneDraft } from "../../contracts/adventure";

export type ReferenceTarget =
  | { kind: "scene" }
  | { kind: "action" | "route"; index: number }
  | { kind: "piece" | "inspect" | "collect"; piece: string };

export type OpenReference = (sceneId: string, target: ReferenceTarget) => void;
type LinkedObject = { id: string; name: string };
export type ThingUse = {
  sceneId: string;
  scene: string;
  role: string;
  source: string;
  target: ReferenceTarget;
  objects?: LinkedObject[];
};

// Index saved references, including inactive branches that still block removal.
export function thingUsage(draft: Draft) {
  const uses = new Map<string, ThingUse[]>();
  const items = new Set(draft.things.filter((t) => t.item).map((t) => t.id));
  for (const [index, scene] of draft.scenes.entries()) {
    const name = scene.name.trim() || `Scene ${index + 1}`;
    // A map action link offers the scene action. It doesn't award a second item.
    const linkedObjects = new Map<string, LinkedObject[]>();
    const rewards = new Set(scene.actions.map((a) => a.effect));
    for (const piece of scene.sceneMap?.pieces ?? []) {
      const link = piece.link;
      if (link?.mode !== "action" || !rewards.has(link.item)) continue;
      const objects = linkedObjects.get(link.item) ?? [];
      objects.push({ id: piece.id, name: piece.name.trim() || piece.sprite });
      linkedObjects.set(link.item, objects);
    }
    function reference(source: string, target: ReferenceTarget) {
      return (
        id: string | undefined,
        role: string,
        objects?: LinkedObject[],
      ) => {
        if (!id) return;
        const list = uses.get(id) ?? [];
        list.push({
          sceneId: scene.id,
          scene: name,
          role,
          source,
          target,
          objects,
        });
        uses.set(id, list);
      };
    }
    function action(
      a: SceneDraft["actions"][number],
      source: string,
      target: ReferenceTarget,
      active = true,
    ) {
      const record = reference(source, target);
      const prefix = active ? "" : "Inactive · ";
      const failure = active && a.ability ? "" : "Inactive · ";
      record(a.when, prefix + "Required");
      record(
        a.effect,
        prefix +
          (items.has(a.effect) ? "Given" : "Set") +
          (a.ability ? " on success" : ""),
        target.kind === "action" ? linkedObjects.get(a.effect) : undefined,
      );
      record(
        a.onSuccess?.spend,
        prefix + (a.ability ? "Spent on success" : "Spent"),
      );
      record(
        a.loss,
        failure + (items.has(a.loss) ? "Given" : "Set") + " on failure",
      );
      record(a.onFailure?.spend, failure + "Spent on failure");
    }
    scene.actions.forEach((a, i) =>
      action(a, a.label.trim() || `Action ${i + 1}`, {
        kind: "action",
        index: i,
      }),
    );
    scene.exits.forEach((route, i) => {
      const record = reference(route.label.trim() || `Route ${i + 1}`, {
        kind: "route",
        index: i,
      });
      record(route.when, "Required for route");
    });
    for (const piece of scene.sceneMap?.pieces ?? []) {
      const object = piece.name.trim() || piece.sprite;
      const link = piece.link;
      const record = reference(object, { kind: "piece", piece: piece.id });
      if (link?.mode === "inspect") record(link.item, "Shown on map");
      if (link?.mode === "collect") record(link.item, "Collectible");
      if (link?.mode === "action" && !rewards.has(link.item))
        record(link.item, "Missing reward action");
      if (piece.inspect)
        action(piece.inspect, `Inspect ${object}`, {
          kind: "inspect",
          piece: piece.id,
        });
      if (piece.collect)
        action(
          piece.collect,
          `Collect ${object}`,
          { kind: "collect", piece: piece.id },
          link?.mode === "collect",
        );
    }
  }
  return uses;
}
