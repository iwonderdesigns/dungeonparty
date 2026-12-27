import { interaction } from "./action";
import { id, type ItemDescription } from "./game";
import { z } from "zod";
export const terrain = [
  "Grass",
  "Dirt",
  "Stone",
  "Wood floor",
  "Water",
  "Sand",
  "Road",
] as const;
export const structures = [
  "Clear",
  "Wall",
  "Door",
  "Window",
  "Fence",
  "Bridge",
  "Stairs",
] as const;
export const sprites = [
  "Hero",
  "Villager",
  "Goblin",
  "Dragon",
  "Chest",
  "Table",
  "Chair",
  "Tree",
  "Rock",
  "Fire",
  "Barrel",
  "Bell",
  "Flag",
  "Crate",
  "Lamp",
  "Wheel",
  "House",
  "Boat",
  "Flowers",
  "Footbridge",
  "Door",
  "DoubleDoor",
  "SmallTable",
  "MediumTable",
  "LargeTable",
  "WoodChair",
  "PlushChair",
  "SmallBench",
  "MediumBench",
  "LargeBench",
  "Bed",
  "Rug",
  "Well",
  "Plant",
  "Painting",
] as const;
const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
export const customGlyph = z
  .string()
  .max(32)
  .refine(
    (value) =>
      value.length <= 32 &&
      /[\p{L}\p{N}\p{P}\p{S}]/u.test(value) &&
      !/[\p{White_Space}\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(value) &&
      Array.from(segmenter.segment(value)).length === 1,
    "Use one emoji, symbol or letter",
  );
const coord = z.int().min(0).max(59);
const point = { x: coord, y: coord };
const size = z.int().min(1).max(60);
export const glyph = z
  .strictObject({
    ...point,
    id: z.string().regex(/^g[a-zA-Z0-9_-]{1,60}$/),
    sprite: z.enum([...sprites, "Custom"]),
    symbol: customGlyph.optional(),
    image: z.uuid().optional(),
    inspect: interaction.optional(),
    collect: interaction.optional(),
    link: z
      .strictObject({
        item: id,
        mode: z.enum(["inspect", "collect", "action"]),
      })
      .optional(),
    name: z.string().max(90),
    description: z.string().max(500),
    notes: z.string().max(500),
    hidden: z.boolean(),
    movable: z.boolean(),
    w: size,
    h: size,
    rotation: z.int().min(0).max(3),
  })
  .refine(
    (piece) => (piece.sprite === "Custom") === (piece.symbol !== undefined),
    "Only custom objects require a glyph",
  )
  .refine(
    (piece) =>
      piece.sprite !== "DoubleDoor" ||
      (piece.rotation % 2
        ? piece.w === 1 && piece.h === 2
        : piece.w === 2 && piece.h === 1),
    "Double doors must span two squares along their orientation",
  );
const dimension = size.min(5);
const layer = z.array(z.string().regex(/^[0-6]{5,60}$/)).max(60);
export const sceneMap = z
  .strictObject({
    width: dimension,
    height: dimension,
    ground: layer,
    build: layer,
    starts: z.array(z.strictObject(point)).length(6),
    pieces: z.array(glyph).max(150),
  })
  .refine(
    (m) =>
      [m.ground, m.build].every(
        (l) => l.length === m.height && l.every((r) => r.length === m.width),
      ) &&
      new Set(m.pieces.map((p) => p.id)).size === m.pieces.length &&
      m.pieces.every((p) => fits(m, p)) &&
      m.starts.every((p) => p.x < m.width && p.y < m.height),
    "Check grid dimensions, piece IDs and footprints",
  );
export type Board = z.infer<typeof sceneMap>;
export type Glyph = z.infer<typeof glyph>;
export type VisiblePiece = Omit<Glyph, "notes" | "hidden"> & {
  notes?: string;
  hidden?: boolean;
  mine?: boolean;
  itemPreview?: ItemDescription & {
    name: string;
    image?: string;
    canCollect: boolean;
  };
  proposals?: {
    kind?: "inspect" | "collect";
    id: string;
    label: string;
    check?: string;
    beforeImage?: string;
  }[];
  discovery?: { text: string; image?: string };
  pendingAction?: string;
  interactionResult?: { text: string; image?: string };
};
// Only use linked text already visible to this audience.
export function mapDescription(piece: VisiblePiece) {
  if (piece.description.trim()) return piece.description;
  const linked = piece.itemPreview?.description;
  return linked?.trim() ? linked : undefined;
}

export type MapView = Omit<Board, "pieces" | "starts"> & {
  pieces: VisiblePiece[];
};
export const mapChanges = z.record(
  z.string(),
  z.record(
    z.string(),
    z.strictObject({
      x: coord.optional(),
      y: coord.optional(),
      hidden: z.boolean().optional(),
      collected: z.literal(true).optional(),
      inspect: z.enum(["success", "failure"]).optional(),
      collect: z.enum(["failure"]).optional(),
      rotation: z.int().min(0).max(3).optional(),
    }),
  ),
);
export function fits(
  m: { width: number; height: number },
  p: { x: number; y: number; w: number; h: number },
) {
  return p.x >= 0 && p.y >= 0 && p.x + p.w <= m.width && p.y + p.h <= m.height;
}
export function glyphAt(
  sprite: Glyph["sprite"],
  x: number,
  y: number,
  id: string,
  w = sprite === "DoubleDoor" ? 2 : 1,
  h = 1,
): Glyph {
  return {
    sprite,
    x,
    y,
    id,
    w,
    h,
    name: sprite,
    hidden: false,
    notes: "",
    description: "",
    movable: true,
    rotation: 0,
  };
}
export function paint(rows: string[], x: number, y: number, tile: number) {
  const row = rows[y];
  rows[y] = row.slice(0, x) + tile + row.slice(x + 1);
}
export const layouts = [
  "Blank",
  "Indoor room",
  "Forest clearing",
  "Village street",
  "Dungeon chamber",
  "Willowbrook",
];
export function layout(kind = 0): Board {
  if (kind === 5) return village();
  const m: Board = {
    width: 20,
    height: 15,
    ground: [],
    build: [],
    pieces: [],
    starts: Array.from({ length: 6 }, (_, i) => ({ x: 7 + i, y: 12 })),
  };
  for (let y = 0; y < 15; y++) {
    let a = "",
      b = "";
    for (let x = 0; x < 20; x++) {
      const edge = x === 0 || x === 19 || y === 0 || y === 14;
      a +=
        kind === 1
          ? 3
          : kind === 4
            ? 2
            : kind === 3 && x >= 7 && x <= 12
              ? 6
              : kind === 2 && (x - 10) ** 2 + (y - 7) ** 2 < 23
                ? 1
                : 0;
      b +=
        edge && (kind === 1 || kind === 4) ? (y === 14 && x === 10 ? 2 : 1) : 0;
    }
    m.ground.push(a);
    m.build.push(b);
  }
  function add(sprite: Glyph["sprite"], x: number, y: number, w = 1, h = 1) {
    m.pieces.push(glyphAt(sprite, x, y, "g" + m.pieces.length, w, h));
  }
  if (kind === 1) {
    add("Table", 4, 5, 3, 2);
    add("Table", 12, 6, 3, 2);
    add("Fire", 9, 1, 2, 2);
  }
  if (kind === 2)
    for (const x of [1, 4, 14, 17])
      for (const y of [1, 6, 11]) add("Tree", x, y, 2, 3);
  if (kind === 3)
    for (const x of [1, 14]) for (const y of [1, 8]) add("House", x, y, 5, 5);
  if (kind === 4) {
    add("Chest", 9, 2, 2);
    for (const x of [4, 14]) for (const y of [4, 9]) add("Rock", x, y, 2, 2);
  }
  return m;
}

// A starter layout made exclusively from editable cells and pieces.
function village(): Board {
  const width = 39,
    height = 22;
  const m: Board = {
    width,
    height,
    ground: Array(height).fill("0".repeat(width)),
    build: Array(height).fill("0".repeat(width)),
    starts: Array.from({ length: 6 }, (_, i) => ({ x: 15 + i, y: 14 })),
    pieces: [],
  };
  const add = (
    sprite: Glyph["sprite"],
    x: number,
    y: number,
    w: number,
    h: number,
  ) =>
    m.pieces.push({
      ...glyphAt(sprite, x, y, "g" + m.pieces.length, w, h),
      movable: false,
    });
  const river = [
    31, 30, 30, 29, 29, 28, 28, 29, 30, 30, 30, 30, 30, 30, 29, 29, 28, 28, 28,
    27, 27, 26,
  ];
  river.forEach((x, y) => {
    for (let dx = 0; dx < 3; dx++) paint(m.ground, x + dx, y, 4);
  });
  function path(points: number[][]) {
    for (let i = 1; i < points.length; i++) {
      let [x, y] = points[i - 1];
      const [a, b] = points[i];
      while (true) {
        if (m.ground[y][x] !== "4") paint(m.ground, x, y, 1);
        if (x === a && y === b) break;
        if (Math.abs(a - x) >= Math.abs(b - y)) x += Math.sign(a - x);
        else y += Math.sign(b - y);
      }
    }
  }
  path([
    [8, 8],
    [8, 10],
    [12, 11],
    [14, 12],
    [18, 12],
    [20, 13],
    [23, 13],
    [26, 12],
    [35, 12],
    [37, 10],
    [38, 10],
  ]);
  path([
    [8, 16],
    [10, 16],
    [11, 14],
    [14, 12],
  ]);
  add("House", 4, 3, 7, 6);
  add("House", 4, 12, 6, 5);
  add("Footbridge", 29, 11, 5, 3);
  for (const [x, y] of [
    [0, 1],
    [2, 0],
    [10, 0],
    [34, 1],
    [36, 3],
    [34, 18],
    [36, 16],
    [1, 17],
    [4, 18],
    [0, 14],
  ])
    add("Tree", x, y, 3, 4);
  for (const [x, y] of [
    [13, 2],
    [16, 7],
    [25, 2],
    [27, 14],
    [11, 17],
    [32, 18],
    [34, 8],
    [8, 19],
    [22, 15],
    [13, 19],
    [3, 10],
    [21, 5],
    [16, 4],
  ])
    add("Flowers", x, y, 1, 1);
  return m;
}

export const furnishings = {
  Door: ["door", 1, 1],
  DoubleDoor: ["double-door", 2, 1],
  Chest: ["chest", 2, 1],
  SmallTable: ["small-table", 1, 1],
  MediumTable: ["medium-table", 2, 2],
  LargeTable: ["large-table", 4, 2],
  WoodChair: ["wood-chair", 1, 1],
  PlushChair: ["plush-chair", 1, 1],
  SmallBench: ["small-bench", 1, 1],
  MediumBench: ["medium-bench", 2, 1],
  LargeBench: ["large-bench", 3, 1],
  Bed: ["bed", 1, 2],
  Rug: ["rug", 3, 2],
  Well: ["well", 2, 2],
  Plant: ["plant", 1, 1],
  Painting: ["painting", 2, 1],
} as const satisfies Partial<
  Record<Glyph["sprite"], readonly [string, number, number]>
>;
export function spriteLabel(sprite: Glyph["sprite"]) {
  return sprite.replace(/([a-z])([A-Z])/g, "$1 $2");
}
export function footprint(sprite: Glyph["sprite"]): readonly [number, number] {
  if (sprite in furnishings) {
    const [, w, h] = furnishings[sprite as keyof typeof furnishings];
    return [w, h];
  }
  if (sprite === "House") return [6, 5];
  if (sprite === "Tree") return [3, 3];
  if (sprite === "Footbridge") return [5, 3];
  return [1, 1];
}

// The editor previews and commits the same stroke. Party start markers are metadata.
export function eraseStroke(
  board: Board,
  points: readonly [number, number][],
): Board {
  const ground = board.ground.slice(),
    build = board.build.slice();
  for (const [x, y] of points) {
    paint(ground, x, y, 0);
    paint(build, x, y, 0);
  }
  const pieces = board.pieces.filter(
    (p) =>
      !points.some(
        ([x, y]) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h,
      ),
  );
  return { ...board, ground, build, pieces };
}

export function oriented(
  piece: Pick<Glyph, "w" | "h" | "rotation">,
  rotation = piece.rotation,
) {
  const swap = rotation % 2 !== piece.rotation % 2;
  return { rotation, w: swap ? piece.h : piece.w, h: swap ? piece.w : piece.h };
}
export function turnPiece(
  map: Pick<Board, "width" | "height">,
  piece: VisiblePiece,
  direction: 1 | -1,
) {
  const next = oriented(piece, (piece.rotation + direction + 4) % 4);
  if (next.w > map.width || next.h > map.height) return null;
  return {
    ...next,
    x: Math.min(piece.x, map.width - next.w),
    y: Math.min(piece.y, map.height - next.h),
  };
}

type Square = { x: number; y: number };

// A hero occupies one square. Breadth-first search gives every viewer the
// same shortest walk, including the start and end. Never route using secrets.
export function heroPath(
  map: MapView,
  hero: Square & { id: string },
  destination: Square,
): Square[] | null {
  const { width, height } = map;
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height;
  if (!inside(hero.x, hero.y) || !inside(destination.x, destination.y))
    return null;
  const start = hero.y * width + hero.x;
  const end = destination.y * width + destination.x;
  const previous = movementGrid(map, hero.id);
  walkGrid(previous, width, start, end);
  if (previous[end] < 0) return null;
  const path: Square[] = [];
  for (let at = end; ; at = previous[at]) {
    path.push({ x: at % width, y: Math.floor(at / width) });
    if (at === start) return path.reverse();
  }
}

// -2 marks blocked cells and -1 marks unvisited open cells.
function movementGrid(
  { width, height, pieces, build }: MapView,
  skip?: string,
) {
  const previous = new Int32Array(width * height).fill(-1);
  for (const p of pieces) {
    if (p.hidden || p.id === skip) continue;
    for (let y = p.y; y < p.y + p.h; y++)
      previous.fill(-2, y * width + p.x, y * width + p.x + p.w);
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const structure = structures[Number(build[y][x])];
      if (
        structure === "Wall" ||
        structure === "Window" ||
        structure === "Fence"
      )
        previous[y * width + x] = -2;
    }
  return previous;
}

// Record predecessors in place. Without a destination, visit the entire component.
function walkGrid(
  previous: Int32Array,
  width: number,
  start: number,
  end?: number,
) {
  const height = previous.length / width;
  const queue = [start];
  previous[start] = start;
  const directions = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (cell === end) break;
    for (const [dx, dy] of directions) {
      const x = (cell % width) + dx,
        y = Math.floor(cell / width) + dy;
      const next = y * width + x;
      if (x < 0 || x >= width || y < 0 || y >= height || previous[next] !== -1)
        continue;
      previous[next] = cell;
      queue.push(next);
    }
  }
  return queue;
}

// Authoring uses the same obstacles and four-way walk as player movement.
export function walkingAreas(map: MapView) {
  const grid = movementGrid(map);
  const sizes: number[] = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== -1) continue;
    const cells = walkGrid(grid, map.width, i);
    for (const cell of cells) grid[cell] = sizes.length;
    sizes.push(cells.length);
  }
  return {
    sizes,
    areaAt(x: number, y: number) {
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) return undefined;
      const area = grid[y * map.width + x];
      return area < 0 ? undefined : area;
    },
  };
}

// Hidden pieces must never affect a player's movement or reveal their location.
export function overlapsHero(
  pieces: readonly VisiblePiece[],
  candidate: Pick<VisiblePiece, "id" | "x" | "y" | "w" | "h" | "hidden">,
) {
  return (
    !candidate.hidden &&
    pieces.some(
      (p) =>
        !p.hidden &&
        p.id !== candidate.id &&
        (candidate.id.startsWith("hero") || p.id.startsWith("hero")) &&
        candidate.x < p.x + p.w &&
        p.x < candidate.x + candidate.w &&
        candidate.y < p.y + p.h &&
        p.y < candidate.y + candidate.h,
    )
  );
}

// Authoring policy only. Saved footprints, including custom sizes in old maps,
// stay authoritative for movement, rotation and hit testing.
export function itemSizing(sprite: Glyph["sprite"]) {
  switch (sprite) {
    case "Chair":
    case "WoodChair":
    case "PlushChair":
    case "Door":
    case "DoubleDoor":
    case "Chest":
    case "Bed":
    case "Plant":
    case "Well":
    case "Lamp":
    case "Barrel":
    case "Crate":
    case "Bell":
    case "Wheel":
    case "Flag":
      return "fixed";
    case "Table":
    case "MediumTable":
    case "SmallBench":
    case "MediumBench":
    case "LargeBench":
    case "Footbridge":
      return "extend";
    default:
      return "proportional";
  }
}

export function resizedFootprint(
  piece: Pick<Glyph, "sprite" | "rotation">,
  axis: "w" | "h",
  value: number,
) {
  const sizing = itemSizing(piece.sprite);
  if (sizing === "fixed" || !Number.isInteger(value) || value < 1) return;
  if (sizing === "extend") return { [axis]: value };
  const [width, height] = footprint(piece.sprite);
  const ratio = piece.rotation % 2 ? height / width : width / height;
  return axis === "w"
    ? { w: value, h: Math.max(1, Math.round(value / ratio)) }
    : { w: Math.max(1, Math.round(value * ratio)), h: value };
}
