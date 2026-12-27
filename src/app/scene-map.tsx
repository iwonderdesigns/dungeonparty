"use client";
import { useConfirm } from "./dialog";
import {
  ObjectLibrary,
  RecentObjects,
  useRecentObjects,
  type Brush,
  type ObjectLibraryData,
} from "./adventures/object-library";
import { TabControl, TabPanel } from "./tab-control";
import { ItemDetails } from "./item-details";
import { AdventureImage, useDuplicateArtwork } from "./adventure-image";
import { MarkdownField } from "./markdown-field";
import { Dropdown } from "./dropdown";
import { ArrowsOutCardinalIcon } from "@phosphor-icons/react/dist/csr/ArrowsOutCardinal";
import { EyeIcon } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { LockIcon } from "@phosphor-icons/react/dist/csr/Lock";
import { LockOpenIcon } from "@phosphor-icons/react/dist/csr/LockOpen";
import { CopyIcon } from "@phosphor-icons/react/dist/csr/Copy";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { ToolboxIcon } from "@phosphor-icons/react/dist/csr/Toolbox";
import { GridFourIcon } from "@phosphor-icons/react/dist/csr/GridFour";
import { MapPinIcon } from "@phosphor-icons/react/dist/csr/MapPin";
import { UsersIcon } from "@phosphor-icons/react/dist/csr/Users";
import { RectangleIcon } from "@phosphor-icons/react/dist/csr/Rectangle";
import { PiecePicker } from "./adventures/piece-picker";
import { IconButton, useHintDismiss } from "./icon-button";
import { CursorIcon } from "@phosphor-icons/react/dist/csr/Cursor";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { EraserIcon } from "@phosphor-icons/react/dist/csr/Eraser";
import { PaintBucketIcon } from "@phosphor-icons/react/dist/csr/PaintBucket";
import { HandPalmIcon } from "@phosphor-icons/react/dist/csr/HandPalm";
import { MapToolbar } from "./map-toolbar";
import { HistoryButtons, type EditHistory } from "./adventures/history-buttons";
import { MapSettings } from "./adventures/map-settings";
import { ArrowsOutIcon } from "@phosphor-icons/react/dist/csr/ArrowsOut";
import { ArrowsInIcon } from "@phosphor-icons/react/dist/csr/ArrowsIn";
import { showHint } from "./hint";
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import { ZoomControl } from "./zoom-control";
import { useMapNavigation } from "./map-navigation";
import { RichText } from "./rich-text";
import { ArrowClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/csr/ArrowCounterClockwise";
import { Art, column, FloorTile, StructureTile } from "./map-art";
import {
  customGlyph,
  turnPiece,
  footprint,
  itemSizing,
  resizedFootprint,
  spriteLabel,
  eraseStroke,
  layout,
  paint,
  terrain,
  structures,
  glyphAt,
  overlapsHero,
  heroPath,
  fits,
  type Board,
  type Glyph,
  mapDescription,
  type MapView,
  type VisiblePiece,
} from "../contracts/maps";
import type { Intent } from "./table";

type Cell = [number, number];
const address = ([x, y]: Cell) => column(x) + (1 + y);
function inside(m: MapView, [x, y]: Cell) {
  return x >= 0 && y >= 0 && x < m.width && y < m.height;
}
function cells(from: Cell, to: Cell, box: boolean) {
  const result: Cell[] = [];
  const [x, y] = from,
    dx = to[0] - x,
    dy = to[1] - y;
  if (box) {
    for (let i = Math.min(x, to[0]); i <= Math.max(x, to[0]); i++)
      for (let j = Math.min(y, to[1]); j <= Math.max(y, to[1]); j++)
        result.push([i, j]);
  } else {
    const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let i = 0; i <= n; i++)
      result.push([x + Math.round((dx * i) / n), y + Math.round((dy * i) / n)]);
  }
  return result;
}
function SymbolEditor({
  symbol,
  onChange,
}: {
  symbol: string;
  onChange: (value: string) => void;
}) {
  const help = useId();
  const [pending, setPending] = useState<string>();
  return (
    <>
      <input
        className="piece-symbol"
        aria-label="Symbol"
        placeholder="◆"
        value={pending ?? symbol}
        aria-invalid={pending !== undefined}
        onFocus={(event) => event.target.select()}
        aria-describedby={pending !== undefined ? help : undefined}
        onKeyDown={(e) => {
          if (e.key === "Escape" && pending !== undefined) {
            e.preventDefault();
            e.stopPropagation();
            setPending(undefined);
          }
        }}
        onChange={(event) => {
          const value = event.target.value.trim();
          if (!customGlyph.safeParse(value).success)
            return setPending(event.target.value);
          setPending(undefined);
          if (value !== symbol) onChange(value);
        }}
      />
      {pending !== undefined && (
        <small id={help} role="alert">
          Use one emoji, symbol or letter. Press Escape to restore the saved
          glyph.
        </small>
      )}
    </>
  );
}

const obviousDetails: Record<Glyph["sprite"], string> = {
  Hero: "A party member. The number on the marker matches the character’s seat.",
  Boat: "Curved sides rise above the water on either side of a narrow hull.",
  Flowers: "Small blossoms cluster together among the green leaves.",
  Footbridge: "Rows of planks form a narrow crossing between the banks.",
  DoubleDoor:
    "Two heavy wooden doors meet beneath a stone lintel. A brass ring hangs on each side of the seam.",
  Door: "A narrow gap traces the edge of the door where it meets the frame.",
  SmallTable: "A compact tabletop with room for a plate and a cup.",
  MediumTable: "A square tabletop with space to sit on each side.",
  LargeTable:
    "A long tabletop leaves room for platters along the center and diners on either side.",
  WoodChair: "A flat wooden seat meets an upright back.",
  PlushChair: "Thick padding rounds out the seat and back.",
  SmallBench: "A short, backless seat with room for one.",
  MediumBench: "A straight seat with space for two to sit side by side.",
  LargeBench: "A long, low seat with room for several people.",
  Bed: "A pillow rests at one end of the covered mattress.",
  Rug: "A woven length of fabric lies flat against the floor.",
  Well: "A raised rim surrounds the dark opening of a shaft.",
  Plant: "Broad leaves fan out from a cluster of stems.",
  Painting: "A gilded frame surrounds a mountain lake at sunset.",
  Barrel: "Bands curve around the wooden staves.",
  Bell: "The rim flares out around a hollow mouth.",
  Chair: "A narrow back rises above the seat.",
  Chest: "A seam runs around the edge of the lid.",
  Crate: "Straight boards meet at square corners.",
  Dragon: "Scales overlap like tiny shields.",
  Fire: "The air shimmers above the flames.",
  Flag: "The loose edge hangs away from the pole.",
  Goblin: "A pair of pointed ears sticks out on either side.",
  House: "The roof projects over the walls.",
  Custom: "",
  Lamp: "A small frame surrounds the light.",
  Rock: "Uneven ridges break up the surface.",
  Table: "The broad top has room to spread out a map.",
  Tree: "Branches spread out above a rough trunk.",
  Villager: "Creases bunch at the elbows of their clothes.",
  Wheel: "Spokes run from the hub to the outer rim.",
};

function description(piece: VisiblePiece) {
  const custom = mapDescription(piece);
  if (custom) return custom;
  if (piece.mine)
    return "This is your hero. The number on the marker matches your seat.";
  return obviousDetails[piece.sprite];
}

const moveCloser = "Move beside this object to inspect it.";

function PieceHint({
  piece,
  anchor,
  dismiss,
}: {
  piece: VisiblePiece;
  anchor: DOMRect;
  dismiss: () => void;
}) {
  const tip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    showHint(tip.current!, anchor);
  }, [anchor]);
  useHintDismiss(true, dismiss);
  const kind =
    mapDescription(piece) || piece.symbol ? "" : spriteLabel(piece.sprite);
  return (
    <div
      ref={tip}
      popover="auto"
      className="tooltip with-heading piece-hint"
      role="tooltip"
      onToggle={(e) => {
        if (e.newState === "closed") dismiss();
      }}
    >
      <strong>
        {piece.name}
        {piece.hidden ? " · Hidden" : ""}
      </strong>
      <RichText>{description(piece)}</RichText>
      <div className="piece-position">
        {kind && kind !== piece.name && kind + " · "}
        {address([piece.x, piece.y])} · {piece.w} × {piece.h}
      </div>
    </div>
  );
}

function proposalLabel(
  kind: "inspect" | "collect" | undefined,
  automatic: boolean,
) {
  if (kind === "inspect") return automatic ? "Inspect" : "Propose inspection";
  if (kind === "collect") return automatic ? "Collect" : "Propose collection";
  return automatic ? "Try" : "Propose";
}

function PieceDetails({
  piece: p,
  act,
  autoConfirm,
}: {
  piece: VisiblePiece;
  act?: (intent: Intent) => void;
  autoConfirm: boolean;
}) {
  const details = description(p);
  const duplicates = useDuplicateArtwork([
    ...(act ? (p.proposals?.map((a) => a.beforeImage) ?? []) : []),
    p.itemPreview?.image,
    p.discovery?.image,
    p.interactionResult?.image,
  ]);
  const shown = new Set<string>();
  function artwork(asset: string | undefined, alt: string) {
    if (!asset || duplicates?.has(asset) || shown.has(asset)) return null;
    shown.add(asset);
    return <AdventureImage asset={asset} alt={alt} className="map-item-art" />;
  }
  return (
    <>
      <RichText>{details}</RichText>
      {act &&
        p.proposals?.map((a) => (
          <div key={a.id} className="map-item-preview">
            {artwork(a.beforeImage, a.label)}
            {a.check && <small>{a.check}</small>}
            <button
              className="choice"
              onClick={() => act({ type: "propose", action: a.id })}
            >
              {proposalLabel(a.kind, autoConfirm)} · {a.label}
            </button>
          </div>
        ))}
      {p.itemPreview && (
        <div className="map-item-preview">
          {artwork(p.itemPreview.image, p.itemPreview.name)}
          {p.itemPreview.canCollect && act ? (
            <button
              onClick={() => act({ type: "collectMapItem", piece: p.id })}
            >
              Collect {p.itemPreview.name}
            </button>
          ) : (
            <strong>{p.itemPreview.name}</strong>
          )}
          <ItemDetails
            gmDescription={p.itemPreview.gmDescription}
            description={
              p.itemPreview.description?.trim() === details.trim()
                ? undefined
                : p.itemPreview.description
            }
          />
        </div>
      )}
      {p.discovery && (
        <div className="map-discovery">
          <strong>Discovered</strong>
          <RichText>{p.discovery.text}</RichText>
          {artwork(p.discovery.image, "Discovered · " + p.name)}
        </div>
      )}
      {p.interactionResult && (
        <div className="map-discovery setback">
          <strong>Failed attempt</strong>
          <RichText>{p.interactionResult.text}</RichText>
          {artwork(p.interactionResult.image, "Failure · " + p.name)}
        </div>
      )}
      {p.pendingAction && (
        <p role="status">Awaiting GM confirmation · {p.pendingAction}</p>
      )}
      {p.notes && (
        <aside>
          GM<RichText>{p.notes}</RichText>
        </aside>
      )}
    </>
  );
}

export function SceneMap({
  feedback,
  feedbackKey,
  children,
  autoConfirm = false,
  initialPiece,
  map,
  objectLibrary,
  editLink,
  linkedDescription,
  board,
  save,
  act,
  player = false,
  onExpand,
  title,
  history,
}: {
  feedback?: ReactNode;
  feedbackKey?: string;
  children?: ReactNode;
  autoConfirm?: boolean;
  initialPiece?: string;
  objectLibrary?: ObjectLibraryData;
  linkedDescription?: (item: string) => string | undefined;
  editLink?: (piece: Glyph, set: (link: Glyph["link"]) => void) => ReactNode;
  title?: string;
  history?: EditHistory;
  map: MapView;
  board?: Board;
  save?: (m: Board) => void;
  player?: boolean;
  onExpand?: (trigger: HTMLButtonElement) => void;
  act?: (intent: Intent) => void;
}) {
  const mine = player && act ? map.pieces.find((v) => v.mine) : undefined;
  const nearby = mine
    ? map.pieces.filter(
        (v) =>
          !v.id.startsWith("hero") &&
          mine.x >= v.x - 1 &&
          mine.x <= v.x + v.w &&
          mine.y >= v.y - 1 &&
          mine.y <= v.y + v.h,
      )
    : [];
  function distant(piece: VisiblePiece) {
    return (
      !!mine &&
      !piece.id.startsWith("hero") &&
      !nearby.some((v) => v.id === piece.id)
    );
  }
  const { shortcuts, remember } = useRecentObjects(objectLibrary);
  const [palette, setPalette] = useState<
    "Landscape" | "Structures" | "Objects"
  >(objectLibrary?.library ? "Objects" : "Landscape");
  const building = palette === "Structures";
  const layer = building ? "build" : "ground";
  const initial =
    initialPiece && map.pieces.find((piece) => piece.id === initialPiece);
  const [selectedTool, setTool] = useState("Select"),
    [selection, setSelection] = useState<string[]>(initial ? [initial.id] : []),
    [tiles, setTiles] = useState({ ground: 0, build: 1 }),
    [choice, setBrush] = useState<Brush>("Chest"),
    [seat, setSeat] = useState(-1);
  const current =
    typeof choice === "string"
      ? choice
      : objectLibrary?.objects.find((item) => item.id === choice.id);
  const tool = selectedTool === "Glyph" && !current ? "Select" : selectedTool;
  const brush = current ?? "Chest";
  const sprite = typeof brush === "string" ? brush : "Custom";
  const brushName = typeof brush === "string" ? spriteLabel(brush) : brush.name;
  const tile = tiles[layer];
  const [overlay, setOverlay] = useState(true);
  const [anchor, setAnchor] = useState<Cell>();
  const [cursor, setCursor] = useState<Cell>(
      initial ? [initial.x, initial.y] : mine ? [mine.x, mine.y] : [0, 0],
    ),
    [grid, setGrid] = useState(true),
    [coords, setCoords] = useState(false),
    [full, setFull] = useState(false),
    [error, setError] = useState(""),
    [move, setMove] = useState(false);
  const libraryOpen = !!objectLibrary?.library;
  function setLibraryOpen(open: boolean) {
    if (open !== libraryOpen) objectLibrary?.navigate(open ? {} : undefined);
  }
  const [trail, setTrail] = useState<Cell[]>([]);
  const { scroll, zoom, setZoom, space } = useMapNavigation();
  useEffect(() => {
    if (!initialPiece) return;
    scroll.current
      ?.querySelector(`[data-piece="${CSS.escape(initialPiece)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [initialPiece, scroll]);
  const [panning, setPanning] = useState(false);
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number }>();
  const [boxStart, setBoxStart] = useState<Cell>();
  const stroke = useRef<
    | {
        start: Cell;
        last: Cell;
        points: Cell[];
        pan: boolean;
        additive: boolean;
        piece?: { id: string; offset: Cell };
        left: number;
        top: number;
      }
    | undefined
  >(undefined);
  function cancelStroke() {
    stroke.current = undefined;
    setPanning(false);
    setTrail([]);
    setGhost(undefined);
    setBoxStart(undefined);
  }
  useEffect(() => {
    window.addEventListener("blur", cancelStroke);
    return () => window.removeEventListener("blur", cancelStroke);
  }, []);
  const panMode = space || tool === "Pan" || panning;
  const editable = !!board;
  const pieces = board
    ? [
        ...board.pieces,
        ...(tool === "Party" ? board.starts : []).map(({ x, y }, i) => ({
          ...glyphAt("Hero", x, y, "hero" + i),
          name: "Hero " + (i + 1),
        })),
      ]
    : map.pieces;
  const [hint, setHint] = useState<{ id: string; anchor: DOMRect }>();
  // Draft links have no player projection. Use their public text for hints
  // without copying it into the editable description or revealing rewards.
  function hintPiece(piece: VisiblePiece) {
    if (distant(piece)) return { ...piece, description: moveCloser };
    if (
      !board ||
      !piece.link ||
      piece.link.mode === "action" ||
      piece.description.trim()
    )
      return piece;
    const text = linkedDescription?.(piece.link.item);
    return text?.trim() ? { ...piece, description: text } : piece;
  }
  const hinted = hint && pieces.find((v) => v.id === hint.id);
  const byId = new Map(pieces.map((v) => [v.id, v]));
  const selectedIds = selection.filter((id) => byId.has(id));
  const selected = selectedIds[0];
  const group = editable && selectedIds.length > 1;
  const p: VisiblePiece | undefined = byId.get(selected);
  function setSelected(id: string) {
    setSelection(id ? [id] : []);
  }
  function toggleItem(at: Cell) {
    const item = hit(at);
    if (!item) return;
    setError("");
    setSelection(
      selectedIds.includes(item.id)
        ? selectedIds.filter((id) => id !== item.id)
        : [...selectedIds, item.id],
    );
    setHint(undefined);
  }
  function selectBox(start: Cell, end: Cell, additive: boolean) {
    const left = Math.min(start[0], end[0]),
      right = Math.max(start[0], end[0]);
    const top = Math.min(start[1], end[1]),
      bottom = Math.max(start[1], end[1]);
    const next = new Set(additive ? selectedIds : []);
    for (const v of board?.pieces ?? []) {
      if (v.x <= right && v.x + v.w > left && v.y <= bottom && v.y + v.h > top)
        next.add(v.id);
    }
    setError("");
    setSelection([...next]);
  }
  // Preview and commit the same translation, anchored on the grabbed object.
  function translated(origin: VisiblePiece, x: number, y: number) {
    const members =
      group && selectedIds.includes(origin.id)
        ? selectedIds.map((id) => byId.get(id)!)
        : [origin];
    return members.map((v) => ({
      ...v,
      x: v.x + x - origin.x,
      y: v.y + y - origin.y,
    }));
  }
  const sidebar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    sidebar.current?.scrollTo(0, 0);
  }, [selected, mine?.x, mine?.y, feedbackKey]);
  const surroundings = nearby.filter((v) => v.id !== selected);
  const hero = p?.id.startsWith("hero");
  const sizing = p && itemSizing(p.sprite);
  function update(fn: (m: Board) => void) {
    if (!board || !save) return;
    const m = structuredClone(board);
    fn(m);
    if (m.pieces.length > 150) return setError("Maximum 150 objects.");
    if (
      m.pieces.some((v) => !fits(m, v)) ||
      m.starts.some((c) => !inside(m, [c.x, c.y]))
    )
      return setError("Keep every footprint and hero start inside the grid.");
    setError("");
    save(m);
  }
  function deleteSelection() {
    if (!editable || !p || hero || stroke.current) return;
    const remove = new Set(selectedIds);
    update((m) => {
      m.pieces = m.pieces.filter((item) => !remove.has(item.id));
    });
    setSelection([]);
    setHint(undefined);
    setMove(false);
  }
  function change(patch: Partial<Glyph>) {
    update((m) =>
      Object.assign(
        m.pieces.find((v) => v.id === selected)!,
        patch,
      ),
    );
  }
  function place(id: string, [x, y]: Cell) {
    const v = byId.get(id);
    if (!v || (!editable && !act)) return;
    if (!editable && !v.movable) return setError("This object is fixed.");
    const moved = translated(v, x, y);
    if (moved.some((item) => !fits(map, item)))
      return setError(
        moved.length > 1
          ? "Keep the entire group inside the grid."
          : "That object extends beyond the grid.",
      );
    if (!editable && overlapsHero(pieces, { ...v, x, y }))
      return setError("That square is occupied. Choose an empty square.");
    if (!editable && id.startsWith("hero") && !heroPath(map, v, { x, y }))
      return setError(
        "No open path to that square. Choose another destination.",
      );
    setMove(false);
    setError("");
    if (editable)
      update((m) => {
        if (id.startsWith("hero")) m.starts[Number(id.slice(4))] = { x, y };
        else {
          const targets = new Map(moved.map((item) => [item.id, item]));
          for (const item of m.pieces) {
            const target = targets.get(item.id);
            if (target) {
              item.x = target.x;
              item.y = target.y;
            }
          }
        }
      });
    else {
      if (player) setSelected("");
      act?.({ type: "moveMapPiece", piece: id, x, y });
    }
  }
  function hit([x, y]: Cell) {
    return pieces.findLast(
      (v) => x >= v.x && x < v.x + v.w && y >= v.y && y < v.y + v.h,
    );
  }
  function apply(at: Cell, points: Cell[] = [at]) {
    if (!inside(map, at)) return;
    const [x, y] = at;
    if (move && p) return place(p.id, at);
    if (mine && !hit(at)) return place(mine.id, at);
    if (!editable || tool === "Select") {
      const item = hit(at);
      if (editable) setError("");
      setSelected(item?.id ?? "");
      const target =
        item &&
        scroll.current?.querySelector<SVGRectElement>(
          `[data-piece="${item.id}"]`,
        );
      setHint(
        target
          ? { id: item.id, anchor: target.getBoundingClientRect() }
          : undefined,
      );
      return;
    }
    if (tool === "Pan") return;
    if (tool === "Glyph") {
      const [w, h] = footprint(sprite);
      const v = glyphAt(
        sprite,
        Math.min(x, map.width - Math.min(w, map.width)),
        Math.min(y, map.height - h),
        "g" + crypto.randomUUID(),
        Math.min(w, map.width),
        h,
      );
      v.name = brushName;
      if (typeof brush !== "string") {
        v.symbol = brush.symbol;
        v.image = brush.image;
      }
      update((m) => m.pieces.push(v));
      setSelected(v.id);
      return;
    }
    if (tool === "Party") {
      update((m) => {
        if (seat >= 0) m.starts[seat] = { x, y };
        else
          m.starts = m.starts.map((_, i) => ({
            x: x + (i % 3),
            y: y + Math.floor(i / 3),
          }));
      });
      return;
    }
    if (tool === "Erase") {
      if (board && save) save(eraseStroke(board, points));
      setError("");
      return;
    }
    update((m) => {
      const rows = m[layer],
        target = rows[y][x];
      if (tool === "Fill") {
        if (String(tile) === target) return;
        const todo: Cell[] = [at];
        while (todo.length) {
          const [a, b] = todo.pop()!;
          if (rows[b]?.[a] !== target) continue;
          paint(rows, a, b, tile);
          todo.push([a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]);
        }
      } else for (const [a, b] of points) paint(rows, a, b, tile);
    });
  }
  function point(e: PointerEvent<SVGSVGElement>): Cell {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.floor(((e.clientX - r.left) * map.width) / r.width),
      Math.floor(((e.clientY - r.top) * map.height) / r.height),
    ];
  }
  const { ask, confirmation } = useConfirm();
  function resize(width: number, height: number) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      Math.min(width, height) < 5 ||
      Math.max(width, height) > 60
    )
      return setError("Use whole dimensions between 5 and 60.");
    if (width < map.width || height < map.height)
      ask({
        title: "Crop this map?",
        text: `Terrain outside the new ${width} × ${height} grid will be removed.`,
        confirm: "Crop map",
        danger: true,
        onConfirm: () => applySize(width, height),
      });
    else applySize(width, height);
  }
  function applySize(width: number, height: number) {
    update((m) => {
      m.width = width;
      m.height = height;
      for (const key of ["ground", "build"] as const)
        m[key] = Array.from({ length: height }, (_, i) =>
          (m[key][i] ?? "").slice(0, width).padEnd(width, "0"),
        );
    });
    setCursor([0, 0]);
  }
  function choose(k: string, next = palette) {
    setPalette(
      next === "Objects" && ["Brush", "Fill", "Rectangle"].includes(k)
        ? "Landscape"
        : next,
    );
    setLibraryOpen(false);
    setError("");
    setTool(k);
    setMove(false);
    setSelected("");
    setAnchor(undefined);
  }
  function toolButton(name: string, Icon: typeof CursorIcon, info?: string) {
    return (
      <IconButton
        label={name}
        info={info}
        aria-pressed={panMode ? name === "Pan" : tool === name}
        onClick={() => choose(name)}
      >
        <Icon />
      </IconButton>
    );
  }
  function inspectPiece(id: string) {
    setSelected(id);
    setTool("Select");
    setMove(false);
  }
  function pickObject(item: Brush) {
    remember(item);
    setBrush(item);
    choose("Glyph", "Objects");
    // The map is inert until the object dialog has closed.
    requestAnimationFrame(() =>
      scroll.current?.querySelector("svg")?.focus({ preventScroll: true }),
    );
  }
  const canRotate =
    !group && !player && p && !hero && (editable || (!!act && p.movable));
  function rotate(direction: 1 | -1) {
    if (!canRotate || !p) return;
    const next = turnPiece(map, p, direction);
    if (!next) return setError("Rotated footprint is larger than this map.");
    if (!editable && overlapsHero(pieces, { ...p, ...next }))
      return setError("A hero is in the way. Move them before rotating.");
    if (editable) change(next);
    else act?.({ type: "rotateMapPiece", piece: p.id, direction });
  }
  // Keep the arrows in place when nothing can turn, so the toolbar never shifts.
  const rotations = !player && (editable || act) && (
    <div className="tool-group" role="group" aria-label="Rotate object">
      <IconButton
        label="Rotate left"
        info={
          canRotate ? "Rotate left (Shift+R)" : "Select an object to rotate"
        }
        aria-disabled={!canRotate}
        onClick={() => rotate(-1)}
      >
        <ArrowCounterClockwiseIcon />
      </IconButton>
      <IconButton
        label="Rotate right"
        info={canRotate ? "Rotate right (R)" : "Select an object to rotate"}
        aria-disabled={!canRotate}
        onClick={() => rotate(1)}
      >
        <ArrowClockwiseIcon />
      </IconButton>
      <b className="tool-value">
        {canRotate && p ? p.rotation * 90 + "°" : "–"}
      </b>
    </div>
  );
  // In play the details float over the map, so they take no room when empty.
  const floating = !!onExpand;
  const idle = floating && !error && !p && !nearby.length;
  const erasing = editable && tool === "Erase";
  const original = ghost && byId.get(ghost.id);
  const preview =
    original && ghost ? translated(original, ghost.x, ghost.y) : [];
  const previewById = new Map(preview.map((item) => [item.id, item]));
  const previewPiece = ghost && previewById.get(ghost.id);
  const occupied =
    !editable && previewPiece && overlapsHero(pieces, previewPiece);
  const inBounds = preview.every((v) => fits(map, v));
  const walking = !editable && original && original.id.startsWith("hero");
  const dropAllowed =
    inBounds &&
    !occupied &&
    (!walking || !previewPiece || !!heroPath(map, original, previewPiece));
  const drawing =
    erasing && trail.length
      ? eraseStroke(board, trail)
      : {
          ...map,
          pieces:
            previewPiece && !walking
              ? [...pieces.filter((v) => !previewById.has(v.id)), ...preview]
              : pieces,
        };
  const selecting = tool === "Select" && !move;
  const painting = ["Brush", "Fill", "Rectangle"].includes(tool);
  const paletteGroup = useId();
  function pickLayer(next: typeof palette) {
    if (next === "Objects") {
      if (shortcuts[0]) setBrush(shortcuts[0]);
      choose(shortcuts.length ? "Glyph" : "Select", next);
    } else choose(painting ? tool : "Brush", next);
  }
  function pickTile(index: number) {
    setTiles({ ...tiles, [layer]: index });
    choose(painting ? tool : "Brush");
  }
  return (
    <div
      className={"atlas" + (full ? " expanded" : "")}
      onKeyDown={(e) => {
        if ((e.target as Element).closest(".entry-editor, .thing-dialog"))
          return;
        if (
          !stroke.current &&
          e.key.toLowerCase() === "r" &&
          canRotate &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          !(e.target as Element).closest(
            "input,select,textarea,[contenteditable]",
          )
        ) {
          e.preventDefault();
          rotate(e.shiftKey ? -1 : 1);
        }
        if (e.key === "Escape") {
          if (stroke.current) {
            e.preventDefault();
            cancelStroke();
            return;
          }
          if (tool === "Glyph") {
            e.preventDefault();
            setTool("Select");
            return;
          }
          if (group) {
            e.preventDefault();
            if (move) setMove(false);
            else setSelected("");
            setError("");
            return;
          }
          if (full || anchor || move) e.preventDefault();
          setFull(false);
          setAnchor(undefined);
          setMove(false);
        }
      }}
    >
      {confirmation}
      {hint && hinted && selecting && !panMode && !ghost && (
        <PieceHint
          piece={hintPiece(hinted)}
          anchor={hint.anchor}
          dismiss={() => setHint(undefined)}
        />
      )}
      {editable && libraryOpen && objectLibrary && (
        <ObjectLibrary
          data={objectLibrary}
          active={tool === "Glyph" ? brush : undefined}
          onPick={pickObject}
          close={() => setLibraryOpen(false)}
        />
      )}
      <div className={editable ? "map-workspace" : "play-map"}>
        <div className="map-stage" data-player={player || undefined}>
          {previewPiece && (
            <div className="dock map-drop" data-valid={dropAllowed}>
              {preview.length > 1
                ? `${preview.length} objects`
                : previewPiece.name}{" "}
              ·{" "}
              {dropAllowed
                ? address([previewPiece.x, previewPiece.y])
                : occupied
                  ? "Occupied"
                  : inBounds
                    ? "No open path"
                    : "Outside map"}
            </div>
          )}
          {overlay && (
            <>
              <div className="dock history">
                {/* The expanded map covers the scene bar. */}
                {full && history && <HistoryButtons history={history} />}
                <IconButton
                  label={
                    onExpand ? "Open full map" : full ? "Collapse" : "Expand"
                  }
                  aria-haspopup={onExpand ? "dialog" : undefined}
                  onClick={(event) =>
                    onExpand ? onExpand(event.currentTarget) : setFull(!full)
                  }
                >
                  {full ? <ArrowsInIcon /> : <ArrowsOutIcon />}
                </IconButton>
              </div>
              <MapToolbar movable={!player}>
                <div className="tool-group">
                  {toolButton("Select", CursorIcon)}
                  {toolButton("Pan", HandPalmIcon)}
                </div>
                {editable && (
                  <>
                    <div
                      className="tool-group"
                      role="group"
                      aria-label="Painting tools"
                    >
                      {toolButton("Brush", PencilSimpleIcon)}
                      {toolButton("Erase", EraserIcon)}
                      {toolButton("Fill", PaintBucketIcon)}
                      {toolButton(
                        "Rectangle",
                        RectangleIcon,
                        "Draw a rectangle",
                      )}
                    </div>
                    <div className="tool-group">
                      {toolButton(
                        "Party",
                        UsersIcon,
                        "Set party starting positions",
                      )}
                    </div>
                  </>
                )}
                {rotations}
                <div className="tool-group" role="group" aria-label="Zoom">
                  <ZoomControl
                    zoom={zoom}
                    min={0.5}
                    max={12}
                    onZoom={setZoom}
                    onFit={() => {
                      setZoom(1);
                      scroll.current?.scrollTo(0, 0);
                    }}
                  />
                </div>
              </MapToolbar>
              {editable && (
                <div className="dock tool-caption">
                  {panMode
                    ? "Pan · drag map"
                    : tool === "Select"
                      ? group
                        ? `${selectedIds.length} objects · drag to move`
                        : "Select · drag to move"
                      : tool === "Glyph"
                        ? `Place ${brushName} · Esc to stop`
                        : tool === "Erase"
                          ? "Erase all layers"
                          : tool}
                </div>
              )}
              {editable && (
                <div className="dock tile-palette">
                  <TabControl
                    group={paletteGroup}
                    label="Paint layer"
                    tabs={["Landscape", "Structures", "Objects"] as const}
                    tab={palette}
                    onSelect={pickLayer}
                  />
                  <TabPanel
                    group={paletteGroup}
                    name="Structures"
                    className="swatches structure-tiles"
                    hidden={!building}
                  >
                    {building &&
                      structures.map((name, k) => (
                        <IconButton
                          key={name}
                          label={name}
                          info={k === 0 ? "Clear structures only" : name}
                          aria-pressed={painting && tile === k}
                          onClick={() => pickTile(k)}
                        >
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <StructureTile name={name} />
                          </svg>
                        </IconButton>
                      ))}
                  </TabPanel>
                  <TabPanel
                    group={paletteGroup}
                    name="Landscape"
                    className="swatches"
                    hidden={palette !== "Landscape"}
                  >
                    {palette === "Landscape" &&
                      (
                        [
                          [0, "grass"],
                          [1, "path"],
                          [4, "water"],
                          [2, "stone"],
                          [3, null],
                          [5, null],
                          [6, null],
                        ] as const
                      ).map(([k, image]) => (
                        <IconButton
                          key={k}
                          label={terrain[k]}
                          aria-pressed={painting && tile === k}
                          onClick={() => pickTile(k)}
                          style={
                            image
                              ? {
                                  backgroundImage:
                                    "url(/maps/" + image + ".png)",
                                }
                              : undefined
                          }
                        >
                          {!image && (
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <FloorTile tile={k} />
                            </svg>
                          )}
                        </IconButton>
                      ))}
                  </TabPanel>
                  <TabPanel
                    group={paletteGroup}
                    name="Objects"
                    className="swatches object-tiles"
                    hidden={palette !== "Objects"}
                  >
                    {palette === "Objects" && (
                      <RecentObjects
                        items={shortcuts}
                        active={tool === "Glyph" ? brush : undefined}
                        pick={pickObject}
                        open={() => setLibraryOpen(true)}
                      />
                    )}
                  </TabPanel>
                </div>
              )}
              {editable && (
                <MapSettings
                  title={title}
                  width={map.width}
                  height={map.height}
                  resize={resize}
                  apply={(index) => {
                    choose("Select");
                    setZoom(1);
                    scroll.current?.scrollTo(0, 0);
                    save?.(layout(index));
                    setCursor([0, 0]);
                    setError("");
                  }}
                />
              )}
            </>
          )}
          <div className="atlas-scroll" ref={scroll}>
            <svg
              role="application"
              data-selecting={selecting && !panMode}
              aria-label={
                mine
                  ? "Scene grid. Arrow keys move the cursor. Enter moves your hero to an empty square or selects an object."
                  : "Scene grid. Arrow keys move the cursor. Enter selects or applies the tool. Shift+Enter toggles an object in editor Select mode. Hold Space and drag to pan. Control or Command and wheel zooms."
              }
              tabIndex={0}
              shapeRendering="crispEdges"
              style={{
                width: !editable
                  ? `min(${zoom * 100}%, calc(var(--play-height, 100000px) * ${(zoom * map.width) / map.height}))`
                  : zoom * 100 + "%",
                touchAction: "none",
                cursor:
                  panning || ghost
                    ? "grabbing"
                    : panMode
                      ? "grab"
                      : selecting
                        ? "default"
                        : "crosshair",
              }}
              viewBox={"0 0 " + map.width * 16 + " " + map.height * 16}
              onKeyDown={(e) => {
                if (
                  editable &&
                  selecting &&
                  !libraryOpen &&
                  !panMode &&
                  (e.key === "Delete" || e.key === "Backspace")
                ) {
                  e.preventDefault();
                  if (!e.repeat) deleteSelection();
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (editable && selecting && e.shiftKey) {
                    toggleItem(cursor);
                    return;
                  }
                  if (tool === "Rectangle") {
                    if (!anchor) {
                      setAnchor(cursor);
                      return;
                    }
                    apply(cursor, cells(anchor, cursor, true));
                    setAnchor(undefined);
                  } else apply(cursor);
                  return;
                }
                const delta: Record<string, Cell> = {
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                };
                const dir = delta[e.key];
                if (!dir) return;
                setHint(undefined);
                e.preventDefault();
                const next: Cell = [cursor[0] + dir[0], cursor[1] + dir[1]];
                if (inside(map, next)) {
                  setCursor(next);
                  const box = scroll.current!;
                  box.scrollTo(
                    ((next[0] + 0.5) * box.scrollWidth) / map.width -
                      box.clientWidth / 2,
                    ((next[1] + 0.5) * box.scrollHeight) / map.height -
                      box.clientHeight / 2,
                  );
                }
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                setHint(undefined);
                const start = point(e);
                if (!inside(map, start)) return;
                e.currentTarget.focus({ preventScroll: true });
                e.currentTarget.setPointerCapture(e.pointerId);
                const target = panMode
                  ? undefined
                  : move
                    ? p
                    : selecting
                      ? hit(start)
                      : undefined;
                const canDrag = target && (editable || (act && target.movable));
                stroke.current = {
                  pan: panMode,
                  additive:
                    editable &&
                    selecting &&
                    (e.shiftKey || e.ctrlKey || e.metaKey),
                  start,
                  last: start,
                  points: [start],
                  piece: canDrag
                    ? {
                        id: target.id,
                        offset: move
                          ? [0, 0]
                          : [start[0] - target.x, start[1] - target.y],
                      }
                    : undefined,
                  left: scroll.current!.scrollLeft + e.clientX,
                  top: scroll.current!.scrollTop + e.clientY,
                };
                if (panMode) {
                  setPanning(true);
                  return;
                }
                setAnchor(undefined);
                setCursor(start);
                if (["Brush", "Rectangle", "Erase"].includes(tool))
                  setTrail([start]);
              }}
              onPointerMove={(e) => {
                const drag = stroke.current;
                if (
                  !drag &&
                  editable &&
                  !panMode &&
                  !selecting &&
                  e.pointerType === "mouse"
                ) {
                  const at = point(e);
                  if (inside(map, at) && address(at) !== address(cursor))
                    setCursor(at);
                  return;
                }
                if (!drag || !e.isPrimary) return;
                if (drag.pan) {
                  scroll.current!.scrollTo(
                    drag.left - e.clientX,
                    drag.top - e.clientY,
                  );
                  return;
                }
                const at = point(e);
                if (at[0] === drag.last[0] && at[1] === drag.last[1]) return;
                if (drag.piece) {
                  const { id, offset } = drag.piece;
                  setGhost({ id, x: at[0] - offset[0], y: at[1] - offset[1] });
                  drag.last = at;
                  if (inside(map, at)) setCursor(at);
                  return;
                }
                if (!inside(map, at)) return;
                if (editable && selecting) {
                  setBoxStart(drag.start);
                  drag.last = at;
                  setCursor(at);
                  return;
                }
                drag.points.push(...cells(drag.last, at, false));
                drag.last = at;
                setCursor(at);
                if (["Brush", "Rectangle", "Erase"].includes(tool))
                  setTrail(
                    tool === "Rectangle"
                      ? cells(drag.start, at, true)
                      : Array.from(
                          new Map(
                            drag.points.map((c) => [address(c), c]),
                          ).values(),
                        ),
                  );
              }}
              onPointerCancel={cancelStroke}
              onLostPointerCapture={() => {
                if (stroke.current) cancelStroke();
              }}
              onPointerUp={(e) => {
                const drag = stroke.current;
                if (!drag || !e.isPrimary) return;
                cancelStroke();
                if (drag.pan) return;
                const at = point(e);
                if (erasing && !inside(map, at)) {
                  apply(drag.last, drag.points);
                  return;
                }
                if (!inside(map, at) || tool === "Pan") return;
                if (drag.piece && address(at) !== address(drag.start)) {
                  const { id, offset } = drag.piece;
                  if (!selectedIds.includes(id)) setSelected(id);
                  place(id, [at[0] - offset[0], at[1] - offset[1]]);
                  return;
                }
                if (
                  editable &&
                  selecting &&
                  !drag.piece &&
                  address(at) !== address(drag.start)
                ) {
                  selectBox(drag.start, at, drag.additive);
                  return;
                }
                if (drag.additive) {
                  toggleItem(at);
                  return;
                }
                apply(
                  at,
                  tool === "Rectangle"
                    ? cells(drag.start, at, true)
                    : drag.points.concat(cells(drag.last, at, false)),
                );
              }}
            >
              <Art
                map={drawing}
                showLocks={!player}
                animateHeroes={!board}
                grid={grid}
                coords={coords}
                selected={previewPiece ? undefined : new Set(selectedIds)}
                hoverLabels={!selecting && !board && !mine}
                cursor={previewPiece || panMode ? undefined : cursor}
              />
              {boxStart && (
                <rect
                  pointerEvents="none"
                  x={Math.min(boxStart[0], cursor[0]) * 16}
                  y={Math.min(boxStart[1], cursor[1]) * 16}
                  width={(Math.abs(boxStart[0] - cursor[0]) + 1) * 16}
                  height={(Math.abs(boxStart[1] - cursor[1]) + 1) * 16}
                  fill="#64f5b52b"
                  stroke="#60ffbb"
                  strokeDasharray="5 3"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {preview.map((item) => (
                <rect
                  key={item.id}
                  data-drop-preview=""
                  pointerEvents="none"
                  x={item.x * 16}
                  y={item.y * 16}
                  width={item.w * 16}
                  height={item.h * 16}
                  fill={dropAllowed ? "#64f5b528" : "#fa536e50"}
                  stroke={dropAllowed ? "#60ffbb" : "#ff4d66"}
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {selecting &&
                !panMode &&
                !ghost &&
                pieces.map((v) => (
                  <rect
                    key={v.id}
                    className="map-target"
                    data-movable={editable || (!!act && v.movable)}
                    x={16 * v.x}
                    y={16 * v.y}
                    width={16 * v.w}
                    height={16 * v.h}
                    fill="transparent"
                    pointerEvents="all"
                    data-piece={v.id}
                    onPointerEnter={(e) => {
                      if (
                        e.pointerType === "mouse" &&
                        !e.buttons &&
                        !stroke.current
                      )
                        setHint({
                          id: v.id,
                          anchor: e.currentTarget.getBoundingClientRect(),
                        });
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === "mouse") setHint(undefined);
                    }}
                  >
                    <desc>
                      {v.name} — {description(hintPiece(v))}
                    </desc>
                  </rect>
                ))}
              {!erasing &&
                trail.map(([x, y]) => (
                  <rect
                    key={x + "-" + y}
                    x={x * 16}
                    y={y * 16}
                    width="16"
                    height="16"
                    fill="#ffe896"
                    opacity=".48"
                  />
                ))}
            </svg>
          </div>
        </div>
        {!player && (
          <div className="map-options">
            <div className="atlas-tools">
              <b>
                {map.width} × {map.height}
              </b>
              <span className="map-shortcuts">
                Space + drag to pan · Ctrl/⌘ + scroll to zoom
              </span>
              {editable ? (
                <IconButton
                  label={overlay ? "Hide tools" : "Show tools"}
                  aria-pressed={overlay}
                  onClick={() => setOverlay(!overlay)}
                >
                  <ToolboxIcon />
                </IconButton>
              ) : (
                <button
                  aria-pressed={overlay}
                  onClick={() => setOverlay(!overlay)}
                >
                  {overlay ? "Hide tools" : "Show tools"}
                </button>
              )}
              {editable ? (
                <IconButton
                  label="Grid"
                  aria-pressed={grid}
                  onClick={() => setGrid(!grid)}
                >
                  <GridFourIcon />
                </IconButton>
              ) : (
                <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
                  Grid
                </button>
              )}
              {editable ? (
                <IconButton
                  label="Coordinates"
                  aria-pressed={coords}
                  onClick={() => setCoords(!coords)}
                >
                  <MapPinIcon />
                </IconButton>
              ) : (
                <button
                  aria-pressed={coords}
                  onClick={() => setCoords(!coords)}
                >
                  Coordinates
                </button>
              )}
            </div>
            {editable && tool === "Party" && (
              <Dropdown
                aria-label="Starting position"
                value={seat}
                onChange={(e) => setSeat(+e.target.value)}
              >
                <option value={-1}>Party start · 3 × 2</option>
                {board.starts.map((_, i) => (
                  <option key={i} value={i}>
                    Hero {i + 1}
                  </option>
                ))}
              </Dropdown>
            )}
            {editable && (
              <p className="map-hint">
                {
                  {
                    Select:
                      "Shift-click objects or drag a box from an empty square to select several. Drag any selected object to move them together.",
                    Brush: "Drag to paint a trail of tiles.",
                    Rectangle: "Drag from one corner to the opposite corner.",
                    Fill: "Replace connected tiles of the same kind.",
                    Erase:
                      "Drag to remove all objects and structures you touch and restore grass. Undo restores the whole stroke.",
                    Party: "Place the starting squares for the party.",
                    Glyph:
                      "Tap each square to place another copy. Choose Select or press Escape to stop.",
                    Pan: "Drag to pan the zoomed map.",
                  }[tool]
                }
              </p>
            )}
          </div>
        )}
        <div
          ref={editable ? undefined : sidebar}
          className={editable ? "piece-panel" : "play-sidebar"}
          data-idle={idle || undefined}
          data-side={mine && mine.x >= map.width / 2 ? "left" : undefined}
        >
          {mine && !floating && (
            <div className="hero-position">
              <strong>
                {mine.name} · {address([mine.x, mine.y])}
              </strong>
              <small>
                Drag your hero or tap an empty square. Move beside an object to
                see its actions.
              </small>
            </div>
          )}
          {feedback}
          {editable && <h2>Object details</h2>}
          {!player && (
            <div className="atlas-tools">
              <output>
                {anchor && "From " + address(anchor) + " → "}
                {address(cursor)} ·{" "}
                {terrain[+map.ground[cursor[1]]?.[cursor[0]]]}{" "}
                {structures[+map.build[cursor[1]]?.[cursor[0]]] !== "Clear" &&
                  structures[+map.build[cursor[1]]?.[cursor[0]]]}
              </output>
              {editable ? (
                <PiecePicker
                  pieces={pieces}
                  selected={p}
                  onSelect={inspectPiece}
                />
              ) : (
                <select
                  aria-label="Inspect object"
                  value={p?.id ?? ""}
                  onChange={(e) => inspectPiece(e.target.value)}
                >
                  <option value="">Inspect an object</option>
                  {pieces.map((v) => (
                    <option key={v.id} value={v.id}>
                      {!v.movable ? "🔒 " : ""}
                      {v.hidden ? "Hidden · " : ""}
                      {v.name} · {address([v.x, v.y])}
                    </option>
                  ))}
                </select>
              )}
              {act && (
                <button onClick={() => act({ type: "resetMapPositions" })}>
                  Reset positions
                </button>
              )}
            </div>
          )}
          {act && !player && !editable && !p && (
            <p className="map-hint">
              Select an object on the map to move, reveal or conceal it.
            </p>
          )}
          {editable && !p && (
            <p className="map-hint">
              Select an object on the map or place one to edit its details.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {group && p && (
            <div className="inspector">
              <strong role="status">
                {selectedIds.length} objects selected
              </strong>
              <p className="map-hint">
                {move
                  ? `Choose the new top-left square for ${p.name} at ${address([p.x, p.y])}. The other objects move with it.`
                  : "Drag any selected object to move the group. Shift-click to add or remove objects."}
              </p>
              <button
                aria-pressed={move}
                onClick={() => {
                  setMove(!move);
                  scroll.current
                    ?.querySelector("svg")
                    ?.focus({ preventScroll: true });
                }}
              >
                {move ? "Cancel move" : "Move group"}
              </button>
              <button onClick={() => choose("Select")}>Clear selection</button>
              <button className="danger" onClick={deleteSelection}>
                Delete {selectedIds.length} objects
              </button>
            </div>
          )}
          {!group && p && (
            <div className="inspector">
              <strong>
                {p.name} · {address([p.x, p.y])} · {p.w} × {p.h}
              </strong>
              {editable && (
                <div className="piece-actions">
                  <IconButton
                    label="Move"
                    info={
                      move ? "Choose destination…" : "Move to another square"
                    }
                    aria-pressed={move}
                    onClick={() => {
                      setTool("Select");
                      setMove(!move);
                    }}
                  >
                    <ArrowsOutCardinalIcon />
                  </IconButton>
                  {!hero && (
                    <>
                      <IconButton
                        label="Rotate 90°"
                        info="Rotate 90° clockwise (R)"
                        onClick={() => rotate(1)}
                      >
                        <ArrowClockwiseIcon />
                      </IconButton>
                      <IconButton
                        label={p.hidden ? "Secret" : "Public"}
                        info={
                          p.hidden ? "Reveal to players" : "Hide from players"
                        }
                        aria-pressed={p.hidden}
                        onClick={() => change({ hidden: !p.hidden })}
                      >
                        {p.hidden ? <EyeSlashIcon /> : <EyeIcon />}
                      </IconButton>
                      <IconButton
                        label={p.movable ? "Movable" : "Fixed"}
                        info={p.movable ? "Fix in place" : "Allow movement"}
                        aria-pressed={!p.movable}
                        onClick={() => change({ movable: !p.movable })}
                      >
                        {p.movable ? <LockOpenIcon /> : <LockIcon />}
                      </IconButton>
                      <IconButton
                        label="Duplicate object"
                        onClick={() => {
                          const id = "g" + crypto.randomUUID();
                          update((m) =>
                            m.pieces.push({
                              ...m.pieces.find((v) => v.id === selected)!,
                              id,
                              x: Math.min(m.width - p.w, p.x + 1),
                            }),
                          );
                          setSelected(id);
                        }}
                      >
                        <CopyIcon />
                      </IconButton>
                      <IconButton
                        label="Delete object"
                        onClick={deleteSelection}
                      >
                        <TrashIcon />
                      </IconButton>
                    </>
                  )}
                </div>
              )}
              {editable && move && (
                <p role="status">Choose a destination on the map.</p>
              )}
              {!editable && !player && act && p.movable && (
                <button
                  aria-pressed={move}
                  onClick={() => {
                    setTool("Select");
                    setMove(!move);
                  }}
                >
                  {move ? "Choose destination…" : "Move"}
                </button>
              )}
              {act && !player && !hero && (
                <button
                  onClick={() =>
                    act({
                      type: "setMapVisibility",
                      piece: p.id,
                      hidden: !p.hidden,
                    })
                  }
                >
                  {p.hidden ? "Reveal" : "Conceal"}
                </button>
              )}
              {editable && !hero ? (
                <>
                  <div className="piece-identity">
                    {p.symbol && (
                      <SymbolEditor
                        key={p.id}
                        symbol={p.symbol}
                        onChange={(symbol) => change({ symbol })}
                      />
                    )}
                    <input
                      aria-label="Name"
                      placeholder="Name"
                      maxLength={90}
                      value={p.name}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                  </div>
                  <div
                    className="piece-size"
                    role="group"
                    aria-label="Object size"
                  >
                    {sizing === "fixed" ? (
                      <small>
                        Fixed size · {p.w} × {p.h}
                      </small>
                    ) : (
                      <>
                        {(["w", "h"] as const).map((k) => (
                          <Fragment key={k}>
                            {k === "h" && <span aria-hidden="true">×</span>}
                            <input
                              aria-label={k === "w" ? "Width" : "Height"}
                              type="number"
                              min={1}
                              max={
                                k === "w" ? map.width - p.x : map.height - p.y
                              }
                              value={p[k]}
                              onChange={(e) => {
                                const size = resizedFootprint(
                                  p,
                                  k,
                                  e.target.valueAsNumber,
                                );
                                if (size) change(size);
                              }}
                            />
                          </Fragment>
                        ))}
                        <small>
                          {sizing === "extend" ? "Independent" : "Proportional"}
                        </small>
                      </>
                    )}
                  </div>
                  {editLink?.(
                    board!.pieces.find((item) => item.id === p.id)!,
                    (link) => change({ link }),
                  )}
                  <MarkdownField
                    label="Description · Players"
                    rows={3}
                    maxLength={500}
                    value={p.description}
                    onChange={(e) => change({ description: e.target.value })}
                  />

                  <MarkdownField
                    label="GM notes · Private"
                    rows={3}
                    maxLength={500}
                    value={p.notes ?? ""}
                    onChange={(e) => change({ notes: e.target.value })}
                  />
                </>
              ) : distant(p) ? (
                <p>{moveCloser}</p>
              ) : (
                <PieceDetails piece={p} act={act} autoConfirm={autoConfirm} />
              )}
            </div>
          )}
          {mine && (!nearby.length || surroundings.length > 0) && (
            <div className="explore">
              {!(floating && !nearby.length) && <h3>Nearby</h3>}
              <div aria-live="polite">
                {!nearby.length && (
                  <small>Move beside an object to see it here.</small>
                )}
                {surroundings.map((v) => (
                  <div className="inspector" key={v.id}>
                    <strong>
                      {v.name} · {address([v.x, v.y])}
                    </strong>
                    <PieceDetails
                      piece={v}
                      act={act}
                      autoConfirm={autoConfirm}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
