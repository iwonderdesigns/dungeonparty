import { expect, it } from "vitest";
import { wheelZoom } from "../src/app/map-navigation";
import {
  createDraft,
  draft,
  withObjectLibrary,
} from "../src/contracts/adventure";
import {
  heroPath,
  mapChanges,
  eraseStroke,
  paint,
  footprint,
  itemSizing,
  turnPiece,
  resizedFootprint,
  sprites,
  furnishings,
  sceneMap,
  layouts,
  layout,
  glyphAt,
} from "../src/contracts/maps";
import { simulate } from "../src/server/publishing/practice";
import { compile } from "../src/server/compile";
import { initial, resolve, project } from "../src/engine/game";
import { parseCampaign } from "../src/engine/content";
import train from "../plans/architecture/examples/midnight-express.json";
it("zooms reversibly with pixel, line and page wheels within map limits", () => {
  expect(wheelZoom(1, -100, 0)).toBe(1.25);
  expect(wheelZoom(1.25, 1, 2)).toBe(1);
  expect(wheelZoom(1, 3, 1)).toBe(wheelZoom(1, 48, 0));
  expect(wheelZoom(1, -2, 0)).toBeGreaterThan(1);
  expect(wheelZoom(1, -2, 0)).toBeLessThan(1.25);
  expect(wheelZoom(11, -200, 0)).toBe(12);
  expect(wheelZoom(0.55, 200, 0)).toBe(0.5);
});
it("keeps chairs fixed, extends plain tables and links detailed art dimensions across rotation", () => {
  for (const sprite of ["Chair", "WoodChair", "PlushChair", "Door"] as const) {
    const piece = glyphAt(sprite, 0, 0, "g1");
    expect(itemSizing(sprite)).toBe("fixed");
    expect(resizedFootprint(piece, "w", 4)).toBeUndefined();
    expect(resizedFootprint(piece, "h", 3)).toBeUndefined();
  }
  const table = glyphAt("MediumTable", 0, 0, "gTable", 2, 2);
  expect({ ...table, ...resizedFootprint(table, "w", 6) }).toMatchObject({
    w: 6,
    h: 2,
  });
  const feast = glyphAt("LargeTable", 0, 0, "gFeast", 4, 2);
  expect(resizedFootprint(feast, "w", 6)).toEqual({ w: 6, h: 3 });
  expect(resizedFootprint({ ...feast, rotation: 1 }, "w", 3)).toEqual({
    w: 3,
    h: 6,
  });
  expect(resizedFootprint({ ...feast, rotation: 3 }, "h", 6)).toEqual({
    w: 3,
    h: 6,
  });
  expect(resizedFootprint(feast, "w", 0)).toBeUndefined();
});

it("renders all extended surfaces with tiled borders and preserves the aspect ratio of existing art", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Art } = await import("../src/app/map-art");
  const map = layout();
  const surfaces = sprites.filter((s) => itemSizing(s) === "extend");
  map.pieces = surfaces.map((sprite, i) =>
    glyphAt(sprite, 0, i, "g" + i, 7, 2),
  );
  map.pieces.push(glyphAt("WoodChair", 0, 9, "gOld", 3, 1));
  const html = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(Art, { map, grid: false, coords: false }),
    ),
  );
  expect(html).toContain(
    'href="/maps/wood-chair.png" width="48" height="16" preserveAspectRatio="xMidYMid meet"',
  );
  expect(html).not.toContain('preserveAspectRatio="none"');
  expect(html.match(/<pattern [^>]*viewBox=/g)).toHaveLength(
    surfaces.length * 9,
  );
});

it("seeds a private library from older drafts once and validates saved objects", () => {
  const d = createDraft(true);
  const piece = {
    ...glyphAt("Custom", 1, 1, "gOne"),
    name: "Torch",
    symbol: "🔥",
    image: crypto.randomUUID(),
  };
  d.scenes[0].sceneMap!.pieces = [piece, { ...piece, id: "gTwo", x: 2 }];
  const saved = draft.parse(withObjectLibrary(d));
  expect(saved.customObjects).toMatchObject([
    { name: "Torch", symbol: "🔥", image: piece.image },
  ]);
  const item = saved.customObjects![0];
  expect(
    draft.safeParse({ ...saved, customObjects: [item, item] }).success,
  ).toBe(false);
  expect(
    draft.safeParse({ ...saved, customObjects: [{ ...item, symbol: "ab" }] })
      .success,
  ).toBe(false);
  expect(
    withObjectLibrary({ ...saved, customObjects: [] }).customObjects,
  ).toEqual([]);
  saved.scenes[0].sceneMap!.pieces = [];
  const published = JSON.stringify(compile(saved, crypto.randomUUID(), 1));
  expect(published).not.toContain(item.id);
  expect(published).not.toContain(piece.image);
});
it("preserves custom glyphs through saving and play without exposing hidden symbols", async () => {
  const d = createDraft(true);
  const map = d.scenes[0].sceneMap!;
  const token = {
    ...glyphAt("Custom", 1, 2, "gMage"),
    name: "Mage",
    symbol: "🧙🏽‍♀️",
    notes: "secret",
  };
  map.pieces = [
    token,
    { ...token, x: 4, id: "gStar", symbol: "✦", hidden: true },
  ];
  const saved = draft.parse(JSON.parse(JSON.stringify(d)));
  expect(saved.scenes[0].sceneMap!.pieces).toEqual(map.pieces);
  const campaign = compile(saved, crypto.randomUUID(), 1);
  const state = initial(campaign);
  const view = project(campaign, state, "guest", 1).sceneMap!;
  expect(view.pieces[0]).toMatchObject({ name: "Mage", symbol: token.symbol });
  expect(view.pieces[0]).not.toHaveProperty("notes");
  expect(JSON.stringify(view)).not.toContain("✦");
  expect(project(campaign, state, "dm", 1).sceneMap!.pieces[1].symbol).toBe(
    "✦",
  );
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Art } = await import("../src/app/map-art");
  const render = (map: typeof view) =>
    renderToStaticMarkup(
      createElement(Art, { map, grid: false, coords: false }),
    );
  const guestArt = render(view);
  expect(guestArt).toContain(token.symbol);
  expect(guestArt).not.toContain("hidden-piece-marker");
  expect(guestArt).not.toContain("fixed-piece-marker");
  const dm = project(campaign, state, "dm", 1).sceneMap!;
  const atK5 = { ...token, x: 10, y: 4, hidden: false };
  const stacked = renderToStaticMarkup(
    createElement(Art, {
      map: {
        ...dm,
        pieces: [
          atK5,
          { ...atK5, id: "gFixed", image: crypto.randomUUID(), movable: false },
        ],
      },
      grid: false,
      coords: false,
      showLocks: true,
    }),
  );
  expect(stacked.match(/fixed-piece-marker/g)).toHaveLength(1);
  expect(stacked).toContain("translate(160 64)");
  expect(stacked).not.toContain("hidden-piece-marker");
  const covered = render({
    ...dm,
    pieces: [...dm.pieces, { ...token, x: 4, id: "gCover", symbol: "☀" }],
  });
  expect(covered.indexOf("hidden-piece-marker")).toBeGreaterThan(
    covered.indexOf("☀"),
  );
  expect(covered).toContain('stroke-dasharray="2 1"');
});

it("requires exactly one visible glyph on custom pieces only", () => {
  const token = glyphAt("Custom", 1, 2, "gToken");
  const accepts = (symbol?: string, sprite = token.sprite) =>
    sceneMap.safeParse({ ...layout(), pieces: [{ ...token, sprite, symbol }] })
      .success;
  for (const symbol of ["A", "⚔️", "é", "🇨🇦"])
    expect(accepts(symbol)).toBe(true);
  for (const symbol of [
    undefined,
    "",
    " ",
    "\u200d",
    "AB",
    "🐈🐈",
    "<svg>",
    "e" + "\u0301".repeat(32),
  ])
    expect(accepts(symbol)).toBe(false);
  expect(accepts("A", "Chest")).toBe(false);
});

it("keeps a double door together through rotation, draft save and publication", () => {
  const d = createDraft(true);
  const map = d.scenes[0].sceneMap!;
  const door = glyphAt("DoubleDoor", 18, 14, "gGrand");
  expect(footprint(door.sprite)).toEqual([2, 1]);
  expect(door).toMatchObject({ w: 2, h: 1 });
  expect(resizedFootprint(door, "w", 4)).toBeUndefined();
  map.pieces = [door];
  expect(draft.parse(d).scenes[0].sceneMap!.pieces).toEqual([door]);
  expect(
    sceneMap.safeParse({ ...map, pieces: [{ ...door, w: 1 }] }).success,
  ).toBe(false);
  const rotated = { ...door, ...turnPiece(map, door, 1) };
  expect(rotated).toMatchObject({ w: 1, h: 2, y: 13, rotation: 1 });
  map.pieces = [rotated];
  const campaign = compile(draft.parse(d), crypto.randomUUID(), 1);
  expect(
    project(campaign, initial(campaign), "guest", 1).sceneMap?.pieces[0],
  ).toMatchObject({ sprite: "DoubleDoor", w: 1, h: 2, rotation: 1 });
});

it("keeps Workshop doors at one square without rewriting published map data", () => {
  expect(footprint("Door")).toEqual([1, 1]);
  const d = createDraft(true);
  const map = d.scenes[0].sceneMap!;
  const door = { ...glyphAt("Door", 3, 4, "gDoor", 1, 2), rotation: 1 };
  const bench = glyphAt("LargeBench", 5, 4, "gBench", 3, 1);
  map.pieces = [door, bench];
  expect(draft.parse(d).scenes[0].sceneMap!.pieces).toEqual([
    { ...door, w: 1, h: 1 },
    bench,
  ]);
  expect(sceneMap.parse(map).pieces[0].h).toBe(2);
});
it("checks all starter layouts and rejects out-of-grid footprints and duplicate IDs", () => {
  layouts.forEach((_, i) =>
    expect(sceneMap.safeParse(layout(i)).success).toBe(true),
  );
  const m = layout();
  m.pieces.push(glyphAt("Dragon", 18, 12, "g1", 2, 3));
  sceneMap.parse(m);
  m.pieces[0].x++;
  expect(sceneMap.safeParse(m).success).toBe(false);
  m.pieces[0].x--;
  m.pieces.push(m.pieces[0]);
  expect(sceneMap.safeParse(m).success).toBe(false);
});
it("persists movement between visits, with no guest secrets or gameplay side effects", () => {
  const d = createDraft(true);
  const p = glyphAt("Chest", 3, 4, "gSecret", 2, 2);
  p.hidden = true;
  p.name = "Smuggled gold";
  p.notes = "Inside the lining";
  d.scenes[0].sceneMap!.pieces.push(p);
  const pkg = compile(
    draft.parse(JSON.parse(JSON.stringify(d))),
    crypto.randomUUID(),
    1,
  );
  const start = initial(pkg);
  const move = {
    type: "moveMapPiece",
    piece: p.id,
    x: 8,
    y: 10,
    commandId: crypto.randomUUID(),
    observedSeq: "0",
    sceneVisit: 1,
  } as const;
  expect(resolve(pkg, start, "guest", move)).toBeNull();
  expect(resolve(pkg, start, "dm", { ...move, x: 19 })).toBeNull();
  expect(resolve(pkg, start, "dm", { ...move, sceneVisit: 2 })).toBeNull();
  const moved = resolve(pkg, start, "dm", move)!;
  expect(project(pkg, moved, "guest", 1).sceneMap).toEqual(
    project(pkg, start, "guest", 0).sceneMap,
  );
  expect(JSON.stringify(project(pkg, moved, "guest", 1))).not.toContain(p.id);
  const visible = resolve(pkg, moved, "dm", {
    ...move,
    type: "setMapVisibility",
    hidden: false,
  })!;
  const guest = project(pkg, visible, "guest", 2);
  expect(guest.sceneMap?.pieces.at(-1)).toMatchObject({
    x: 8,
    y: 10,
    name: p.name,
  });
  expect(JSON.stringify(guest)).not.toContain(p.notes);
  expect(project(pkg, visible, "dm", 2).sceneMap?.pieces.at(-1)?.notes).toBe(
    p.notes,
  );
  const reset = resolve(pkg, visible, "dm", {
    ...move,
    type: "resetMapPositions",
  })!;
  expect(project(pkg, reset, "guest", 3).sceneMap?.pieces.at(-1)).toMatchObject(
    { x: 3, y: 4 },
  );
  expect(reset.history).toEqual([]);
  expect(start.maps).toEqual({});
});
it("supports mapless revisions and return trips", () => {
  const pkg = parseCampaign(train);
  const first = pkg.scenes[0];
  const second = structuredClone(first);
  second.id = "detour";
  second.exits[1].to = first.id;
  pkg.scenes.push(second);
  first.exits[1].to = second.id;
  const c = { commandId: crypto.randomUUID(), observedSeq: "0", sceneVisit: 1 };
  const piece = first.sceneMap!.pieces[0].id;
  const moved = resolve(pkg, initial(pkg), "dm", {
    ...c,
    type: "moveMapPiece",
    piece,
    x: 0,
    y: 0,
  })!;
  const away = resolve(pkg, moved, "dm", { ...c, type: "advance", exit: 1 })!;
  expect(away.scene).toBe(second.id);
  expect(project(pkg, away, "dm", 2).sceneMap?.pieces[0].x).not.toBe(0);
  const back = resolve(pkg, away, "dm", {
    ...c,
    type: "advance",
    exit: 1,
    sceneVisit: 2,
  })!;
  expect(project(pkg, back, "dm", 3).sceneMap?.pieces[0].x).toBe(0);
  delete first.sceneMap;
  expect(project(pkg, initial(pkg), "dm", 0).sceneMap).toBeUndefined();
});

it("labels the entire visible footprint with public copy only", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Art } = await import("../src/app/map-art");
  const map = layout();
  map.pieces.push({
    ...glyphAt("Chest", 2, 3, "gChest", 3, 2),
    description: "Iron bound",
    notes: "Private key",
  });
  const html = renderToStaticMarkup(
    createElement(
      "svg",
      null,
      createElement(Art, { map, grid: true, coords: true, hoverLabels: true }),
    ),
  );
  expect(html).toContain(
    'x="32" y="48" width="48" height="32" fill="transparent"',
  );
  expect(html).toContain("<title>Chest — Iron bound</title>");
  expect(html).not.toContain("Private key");
});

it("round trips the village as editable map data", () => {
  const d = createDraft(true);
  const board = layout(layouts.indexOf("Willowbrook"));
  d.scenes[0].sceneMap = board;
  const data = draft.parse(JSON.parse(JSON.stringify(d)));
  const pkg = compile(data, crypto.randomUUID(), 1);
  const map = project(pkg, initial(pkg), "guest", 0).sceneMap!;
  expect(map.ground).toEqual(board.ground);
  expect(map.pieces.filter((p) => p.sprite === "House")).toHaveLength(2);
  expect(map.pieces.some((p) => p.sprite === "Footbridge" && p.w === 5)).toBe(
    true,
  );
});

it("erases overlapping footprints, structures and terrain without changing the undo snapshot", () => {
  const m = layout();
  m.pieces.push(
    glyphAt("LargeTable", 2, 3, "gTable", 4, 2),
    { ...glyphAt("Chest", 5, 4, "gSecret"), hidden: true, movable: false },
    glyphAt("SmallBench", 7, 4, "gKept"),
  );
  paint(m.ground, 5, 4, 4);
  paint(m.build, 5, 4, 2);
  paint(m.build, 6, 4, 1);
  const before = structuredClone(m);
  const after = eraseStroke(m, [
    [5, 4],
    [6, 4],
  ]);
  expect(after.pieces.map((p) => p.id)).toEqual(["gKept"]);
  expect(after.build[4].slice(5, 7)).toBe("00");
  expect(after.ground[4][5]).toBe("0");
  expect(after.starts).toEqual(before.starts);
  expect(m).toEqual(before);
  sceneMap.parse(after);
});
it("round trips each furniture preset and its footprint", () => {
  const m = layout();
  for (const sprite of Object.keys(furnishings) as Array<
    keyof typeof furnishings
  >) {
    const [w, h] = footprint(sprite);
    m.pieces.push(glyphAt(sprite, 0, 0, "g" + sprite, w, h));
  }
  expect(sceneMap.parse(m)).toEqual(m);
  expect(footprint("LargeBench")).toEqual([3, 1]);
  expect(footprint("LargeTable")).toEqual([4, 2]);
  expect(footprint("Painting")).toEqual([2, 1]);
});
it("renders selectable targets covering whole movable pieces", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SceneMap } = await import("../src/app/scene-map");
  const map = layout();
  map.pieces.push(glyphAt("LargeTable", 2, 3, "gTable", 4, 2));
  const html = renderToStaticMarkup(
    createElement(SceneMap, { map, board: map }),
  );
  expect(html).toContain("A long tabletop leaves room");
  expect(html).toContain(
    'class="map-target" data-movable="true" x="32" y="48" width="64" height="32"',
  );
});
it("rotates a movable piece at the edge, persists the footprint and resets it", () => {
  const d = createDraft(true);
  const m = d.scenes[0].sceneMap!;
  m.pieces = [glyphAt("LargeTable", 16, 13, "gTable", 4, 2)];
  const pkg = compile(d, crypto.randomUUID(), 1);
  const start = initial(pkg);
  const base = {
    sceneVisit: 1,
    commandId: crypto.randomUUID(),
    observedSeq: "0",
  };
  const turn = {
    ...base,
    type: "rotateMapPiece",
    piece: "gTable",
    direction: 1,
  } as const;
  expect(resolve(pkg, start, "guest", turn)).toBeNull();
  const next = resolve(pkg, start, "dm", turn)!;
  next.maps = mapChanges.parse(JSON.parse(JSON.stringify(next.maps)));
  const read = (state: typeof start) =>
    project(pkg, state, "guest", 1).sceneMap!.pieces[0];
  expect(read(next)).toMatchObject({ rotation: 1, x: 16, y: 11, w: 2, h: 4 });
  expect(
    resolve(pkg, next, "dm", {
      ...base,
      type: "moveMapPiece",
      piece: "gTable",
      x: 16,
      y: 12,
    }),
  ).toBeNull();
  expect(
    read(resolve(pkg, next, "dm", { ...turn, direction: -1 })!),
  ).toMatchObject({ rotation: 0, w: 4, h: 2 });
  expect(
    read(resolve(pkg, next, "dm", { ...base, type: "resetMapPositions" })!),
  ).toEqual(read(start));
  pkg.scenes[0].sceneMap!.pieces[0].movable = false;
  expect(resolve(pkg, start, "dm", turn)).toBeNull();
});

it("shows shared artwork once per nearby or selected object while keeping its actions and distinct art", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SceneMap } = await import("../src/app/scene-map");
  const painting = {
    ...glyphAt("Painting", 7, 11, "gArt"),
    proposals: [
      { id: "inspection", label: "Study the frame", beforeImage: "portrait" },
    ],
    itemPreview: {
      name: "Portraits",
      image: "portrait",
      canCollect: false,
      description: "Three family portraits.",
    },
    discovery: { text: "A signature", image: "detail" },
  };
  const map = {
    ...layout(),
    pieces: [painting, { ...glyphAt("Hero", 7, 12, "hero0"), mine: true }],
  };
  const distant = renderToStaticMarkup(
    createElement(SceneMap, {
      map: {
        ...map,
        pieces: [painting, { ...glyphAt("Hero", 1, 1, "hero0"), mine: true }],
      },
      initialPiece: painting.id,
      player: true,
      act: () => {},
    }),
  );
  expect(distant).toContain("Move beside this object");
  expect(distant).not.toMatch(
    /Inspect object|Three family portraits|Study the frame|A signature|map-item-art/,
  );
  for (const initialPiece of [undefined, painting.id]) {
    const html = renderToStaticMarkup(
      createElement(SceneMap, {
        map,
        initialPiece,
        player: true,
        act: () => {},
      }),
    );
    expect(html.match(/map-item-art/g)).toHaveLength(2);
    expect(html).not.toContain("mountain lake");
    expect(html).toContain("Painting — Three family portraits.");
    expect(
      html.split('class="play-sidebar"')[1].match(/Three family portraits/g),
    ).toHaveLength(1);
    expect(html).toContain("Study the frame");
    expect(html).toContain("Portraits");
    expect(html).toContain("A signature");
  }
});

it("uses public linked descriptions for editor hints without changing the draft or exposing action rewards", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SceneMap } = await import("../src/app/scene-map");
  const board = layout();
  const piece = glyphAt("Painting", 4, 2, "gPainting");
  board.pieces = [piece];
  piece.link = { mode: "inspect", item: "portrait" };
  const render = () =>
    renderToStaticMarkup(
      createElement(SceneMap, {
        map: board,
        board,
        linkedDescription: () => "Family portrait",
      }),
    );
  expect(render()).toContain("Painting — Family portrait");
  expect(render()).not.toContain("mountain lake");
  expect(piece.description).toBe("");
  piece.description = "Hand-painted frame";
  expect(render()).toContain("Painting — Hand-painted frame");
  piece.description = " ";
  piece.link.mode = "action";
  expect(render()).not.toContain("Family portrait");
  expect(render()).toContain("mountain lake");
});

it("allows only the seated hero to explore and shows adjacent public details without a roll", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { SceneMap } = await import("../src/app/scene-map");
  const pkg = parseCampaign(train);
  const board = pkg.scenes[0].sceneMap!;
  board.pieces = [
    {
      ...glyphAt("Chest", 2, 2, "gChest", 2, 2),
      description: "A brass latch",
      notes: "Trap inside",
    },
    {
      ...glyphAt("Chest", 4, 4, "gHidden"),
      hidden: true,
      description: "Secret lock",
    },
  ];
  const start = initial(pkg);
  const context = {
    size: 2,
    seat: 1,
    roll: () => {
      throw Error("Unexpected roll");
    },
  };
  const move = {
    type: "moveMapPiece",
    piece: "hero1",
    x: 4,
    y: 4,
    observedSeq: "0",
    sceneVisit: 1,
    commandId: crypto.randomUUID(),
  } as const;
  for (const change of [
    { piece: "hero0" },
    { x: 3, y: 3 },
    board.starts[0],
    { piece: "gChest" },
    { x: board.width },
    { sceneVisit: 2 },
  ])
    expect(
      resolve(pkg, start, "guest", { ...move, ...change }, context),
    ).toBeNull();
  expect(
    resolve(pkg, start, "dm", { ...move, x: 2, y: 2 }, context),
  ).toBeNull();
  const moved = resolve(pkg, start, "guest", move, context)!;
  expect(
    resolve(
      pkg,
      moved,
      "dm",
      { ...move, piece: "gChest", x: 3, y: 3 },
      context,
    ),
  ).toBeNull();
  const revealed = resolve(
    pkg,
    moved,
    "dm",
    { ...move, type: "setMapVisibility", piece: "gHidden", hidden: false },
    context,
  )!;
  const positions = (role: "dm" | "guest") =>
    project(pkg, revealed, role, 2, context).sceneMap!.pieces.find(
      (p) => p.id === "hero1",
    )!;
  expect(positions("guest")).not.toMatchObject({ x: 4, y: 4 });
  expect(positions("dm")).toMatchObject({
    x: positions("guest").x,
    y: positions("guest").y,
  });
  expect(moved).toEqual({
    ...start,
    maps: { [start.scene]: { hero1: { x: 4, y: 4 } } },
  });
  const concealed = resolve(
    pkg,
    revealed,
    "dm",
    { ...move, type: "setMapVisibility", piece: "gHidden", hidden: true },
    context,
  )!;
  expect(
    project(pkg, concealed, "guest", 3, context).sceneMap!.pieces.find(
      (p) => p.id === "hero1",
    ),
  ).toEqual(positions("guest"));
  const render = (state: typeof start) => {
    const map = project(pkg, state, "guest", 1, context).sceneMap!;
    expect(map.pieces.filter((v) => v.movable).map((v) => v.id)).toEqual([
      "hero1",
    ]);
    const html = renderToStaticMarkup(
      createElement(SceneMap, { map, player: true, act: () => {} }),
    );
    expect(html).not.toMatch(/Secret lock|Trap inside|Reset positions/);
    return html.split('class="play-sidebar"')[1];
  };
  expect(render(moved)).toContain("A brass latch");
  expect(
    render(resolve(pkg, moved, "guest", { ...move, x: 5 }, context)!),
  ).not.toContain("A brass latch");
});

it("requires explicit collection permission and never exposes hidden items or action rewards", () => {
  const d = createDraft(true);
  const scene = d.scenes[0];
  const art = crypto.randomUUID();
  d.things[0].image = art;
  const map = scene.sceneMap!;
  map.pieces = [
    {
      ...glyphAt("Painting", 1, 2, "gPicture"),
      link: { item: "lens", mode: "inspect" },
    },
    {
      ...glyphAt("Chest", 3, 2, "gChest"),
      link: { item: "lens", mode: "action" },
    },
    {
      ...glyphAt("Lamp", 6, 2, "gLamp"),
      hidden: true,
      link: { item: "lens", mode: "collect" },
    },
    glyphAt("Chair", 8, 2, "gChair"),
  ];
  const pkg = compile(draft.parse(d), "test", 1);
  const ctx = { seat: 0, size: 1 };
  const base = {
    sceneVisit: 1,
    commandId: crypto.randomUUID(),
    observedSeq: "0",
  };
  const start = resolve(
    pkg,
    initial(pkg),
    "guest",
    { ...base, type: "recruit", kind: 0 },
    ctx,
  )!;
  const pieces = (state: typeof start) =>
    project(pkg, state, "guest", 1, ctx).sceneMap!.pieces;
  const shown = pieces(start);
  expect(shown[0].itemPreview).toEqual({
    name: "Spare lens",
    image: art,
    canCollect: false,
  });
  expect(shown[1].proposals).toEqual([
    { id: "action0", label: "Search the stairs" },
  ]);
  expect(JSON.stringify(shown[1])).not.toContain(art);
  expect(shown[1]).not.toHaveProperty("link");
  expect(shown.some((p) => p.id === "gLamp")).toBe(false);
  const take = { ...base, type: "collectMapItem", piece: "gLamp" } as const;
  for (const piece of map.pieces)
    expect(
      resolve(pkg, start, "guest", { ...take, piece: piece.id }, ctx),
    ).toBeNull();
  const revealed = resolve(
    pkg,
    start,
    "dm",
    { ...base, type: "setMapVisibility", piece: "gLamp", hidden: false },
    ctx,
  )!;
  expect(resolve(pkg, revealed, "dm", take, ctx)).toBeNull();
  expect(
    resolve(pkg, revealed, "guest", { ...take, sceneVisit: 2 }, ctx),
  ).toBeNull();
  const proposed = resolve(
    pkg,
    revealed,
    "guest",
    { ...base, type: "propose", action: "action0" },
    ctx,
  )!;
  expect(resolve(pkg, proposed, "guest", take, ctx)).toBeNull();
  const earned = resolve(
    pkg,
    proposed,
    "dm",
    { ...base, type: "confirm", proposalId: base.commandId },
    ctx,
  )!;
  expect(earned.pack).toEqual(["Spare_lens"]);
  expect(pieces(earned).find((p) => p.id === "gChest")).toBeDefined();
  expect(resolve(pkg, earned, "guest", take, ctx)).toBeNull();
  const collected = resolve(pkg, revealed, "guest", take, ctx)!;
  expect(collected.pack).toEqual(["Spare_lens"]);
  expect(resolve(pkg, collected, "guest", take, ctx)).toBeNull();
  const reset = resolve(
    pkg,
    collected,
    "dm",
    { ...base, type: "resetMapPositions" },
    ctx,
  )!;
  expect(pieces(reset).some((p) => p.id === "gLamp")).toBe(false);
  scene.actions[0].effect = "";
  expect(() => compile(d, "test", 1)).toThrow(/action that awards/);
  d.things[0].item = false;
  expect(() => compile(d, "test", 1)).toThrow(/Choose an item/);
});

it("can rehearse a route unlocked by collecting an object", () => {
  const d = createDraft(true);
  const scene = d.scenes[0];
  scene.actions = [];
  scene.exits[1].when = "lens";
  scene.sceneMap!.pieces[0].link = { item: "lens", mode: "collect" };
  const result = simulate(compile(d, "pickup", 1));
  expect(result.accept.result).toBe("finished");
  expect(result.skip.result).toBe("finished");
});

it("walks the shortest grid route around footprints and heroes, ignoring hidden objects", () => {
  const map = layout();
  const hero = glyphAt("Hero", 1, 2, "hero0");
  const end = { x: 5, y: 2 };
  map.pieces = [
    hero,
    glyphAt("Table", 2, 1, "gTable", 3, 2),
    glyphAt("Hero", 3, 3, "hero1"),
    { ...glyphAt("Chest", 2, 3, "gHidden"), hidden: true },
  ];
  const path = heroPath(map, hero, end)!;
  expect(path).toHaveLength(9);
  expect(path[0]).toEqual({ x: 1, y: 2 });
  expect(path.at(-1)).toEqual(end);
  for (const [i, { x, y }] of path.entries()) {
    if (i)
      expect(Math.abs(x - path[i - 1].x) + Math.abs(y - path[i - 1].y)).toBe(1);
    expect(x >= 2 && x <= 4 && y >= 1 && y <= 2).toBe(false);
    expect([x, y]).not.toEqual([3, 3]);
  }
  map.pieces.splice(2, 1);
  const shorter = heroPath(map, hero, end)!;
  expect(shorter).toHaveLength(7);
  expect(shorter).toContainEqual({ x: 2, y: 3 });
  expect(heroPath(map, hero, { x: 4, y: 2 })).toBeNull();
  expect(heroPath(map, hero, { x: map.width, y: 2 })).toBeNull();
});

it("rejects an enclosed destination on the server until the door opens", () => {
  const pkg = parseCampaign(train);
  const board = pkg.scenes[0].sceneMap!;
  board.pieces = [glyphAt("Chair", 4, 5, "gChair")];
  paint(board.build, 5, 4, 1);
  paint(board.build, 6, 5, 3);
  paint(board.build, 5, 6, 4);
  paint(board.build, 5, 5, 0);
  const state = initial(pkg);
  const move = {
    type: "moveMapPiece",
    piece: "hero0",
    x: 5,
    y: 5,
    commandId: crypto.randomUUID(),
    observedSeq: "0",
    sceneVisit: 1,
  } as const;
  for (const role of ["guest", "dm"] as const) {
    expect(resolve(pkg, state, role, move, { seat: 0, size: 1 })).toBeNull();
  }
  paint(board.build, 5, 6, 2);
  expect(
    resolve(pkg, state, "guest", move, { seat: 0, size: 1 })?.maps[state.scene]
      .hero0,
  ).toMatchObject({ x: 5, y: 5 });
});
