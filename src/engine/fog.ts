import type { Draft, SceneDraft } from "../contracts/adventure";
import type {
  Atlas,
  AtlasView,
  FogState,
  Point,
  Region,
} from "../contracts/fog";

// Fill vacant slots for older drafts without changing their saved content.
export function positions(scenes: SceneDraft[]) {
  const points = new Map<string, Point>();
  for (const s of scenes)
    if (s.storyPosition) points.set(s.id, s.storyPosition);
  let slot = 0;
  for (const s of scenes) {
    if (points.has(s.id)) continue;
    let p: Point;
    do {
      const col = slot % 4;
      p = {
        x: 112 + col * 195,
        y: 116 + Math.floor(slot / 4) * 154 + (col % 2) * 64,
      };
      slot++;
    } while (
      [...points.values()].some(
        (q) => Math.abs(p.x - q.x) < 160 && Math.abs(p.y - q.y) < 80,
      )
    );
    points.set(s.id, p);
  }
  return points;
}

export function imageSize(width: number, height: number) {
  const scale = Math.min(
    4840 / height,
    2480 / width,
    Math.max(1, 1200 / width),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
export function mapSize(
  pins: Map<string, Point>,
  regions: Region[],
  art?: { width: number; height: number },
) {
  const corners = regions.flatMap((r) => r.polygon);
  return {
    width: Math.min(
      2480,
      Math.max(
        810,
        art?.width ?? 0,
        ...[...pins.values()].map((p) => p.x + 155),
        ...corners.map((p) => p.x),
      ),
    ),
    height: Math.min(
      4840,
      Math.max(
        470,
        art?.height ?? 0,
        ...[...pins.values()].map((p) => p.y + 140),
        ...corners.map((p) => p.y),
      ),
    ),
  };
}
export function layoutFor(
  d: Draft,
  art?: { width: number; height: number },
): Atlas {
  const points = positions(d.scenes);
  const regions = d.regions ?? [];
  return {
    ...mapSize(points, regions, art),
    regions,
    pins: d.scenes.map((s) => ({
      id: s.id,
      name: s.name,
      ...points.get(s.id)!,
    })),
  };
}

export function arrive(
  regions: Region[],
  scene: string,
  ending: boolean,
  previous?: FogState,
  from?: string,
): FogState {
  const visible = regions.map((r, i) =>
    Boolean(
      previous?.visible[i] ||
      (!previous && r.trigger === "start") ||
      (r.trigger === "enter" && r.scenes.includes(scene)) ||
      (r.trigger === "complete" &&
        ((from && r.scenes.includes(from)) ||
          (ending && r.scenes.includes(scene)))),
    ),
  );
  return {
    visible,
    visited: [...new Set([...(previous?.visited ?? []), scene])],
    version: previous
      ? previous.version +
        Number(visible.some((v, i) => v !== previous.visible[i]))
      : 0,
  };
}

export function setRegion(
  fog: FogState,
  region: number,
  visible: boolean,
): FogState {
  return {
    ...fog,
    version: fog.version + 1,
    visible: fog.visible.map((v, i) => (i === region ? visible : v)),
  };
}

export function polygonPoints(polygon: Point[]) {
  return polygon.map((p) => p.x + "," + p.y).join(" ");
}
function inside(p: Point, poly: Point[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      hit = !hit;
  }
  return hit;
}
export function atlasView(
  layout: Atlas,
  fog: FogState,
  route: string[],
  dm: boolean,
): AtlasView {
  const { width, height, regions } = layout;
  const known = layout.pins.filter(
    (p) =>
      dm ||
      (fog.visited.includes(p.id) &&
        (!regions.length ||
          regions.some((r, i) => fog.visible[i] && inside(p, r.polygon)))),
  );
  const paths: [Point, Point][] = [];
  for (let i = 1; i < route.length; i++) {
    const a = known.find((p) => p.id === route[i - 1]),
      b = known.find((p) => p.id === route[i]);
    if (a && b)
      paths.push([
        { x: a.x, y: a.y },
        { x: b.x, y: b.y },
      ]);
  }
  return {
    width,
    height,
    version: fog.version,
    paths,
    pins: known.map(({ id, x, y, name }) => ({
      x,
      y,
      name,
      current: id === route.at(-1),
    })),
    controls:
      dm && regions.length
        ? regions.map(({ name, polygon }, i) => ({
            name,
            polygon,
            visible: fog.visible[i],
          }))
        : undefined,
  };
}
