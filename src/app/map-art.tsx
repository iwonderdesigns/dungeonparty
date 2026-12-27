import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAdventureImage } from "./adventure-image";
import {
  furnishings,
  footprint,
  heroPath,
  itemSizing,
  mapDescription,
  type VisiblePiece,
  sprites,
  structures,
  type MapView,
} from "../contracts/maps";

// Each row is an eight-pixel strip. Dots are transparent.
const atlas = [
  [
    "..1111..",
    ".155551.",
    ".155551.",
    ".134431.",
    "..1331..",
    ".155551.",
    "15155151",
    ".11..11.",
  ],
  [
    "..1111..",
    ".122221.",
    ".123321.",
    ".134431.",
    "..1331..",
    ".166661.",
    "16666661",
    ".11..11.",
  ],
  [
    "1.1111.1",
    "11666611",
    "16666661",
    ".141141.",
    ".167761.",
    "..1111..",
    ".122221.",
    "11....11",
  ],
  [
    "1..11..1",
    "71177117",
    "17777771",
    ".174471.",
    "11777711",
    "71733717",
    "..1771..",
    ".11..11.",
  ],
  [
    "........",
    ".111111.",
    "13333331",
    "12222221",
    "14411441",
    "12244221",
    "12222221",
    "11111111",
  ],
  [
    "11111111",
    "13333331",
    "12222221",
    "13333331",
    "12222221",
    "11111111",
    "12....21",
    "11....11",
  ],
  [
    ".111111.",
    ".133331.",
    ".122221.",
    ".111111.",
    ".133331.",
    ".122221.",
    ".12..21.",
    ".11..11.",
  ],
  [
    "...11...",
    "..1661..",
    ".166561.",
    "..1651..",
    ".166561.",
    "16665551",
    "..1221..",
    "..1111..",
  ],
  [
    "........",
    "...111..",
    "..18881.",
    ".1888991",
    "18889991",
    "19999991",
    ".111111.",
    "........",
  ],
  [
    "....7...",
    "...77...",
    "..773.7.",
    ".733377.",
    ".734437.",
    "..3333..",
    ".122221.",
    "12211221",
  ],
  [
    "..1111..",
    ".133331.",
    ".188881.",
    ".122321.",
    ".122321.",
    ".188881.",
    ".122221.",
    "..1111..",
  ],
  [
    "...44...",
    "..1331..",
    ".143331.",
    ".143331.",
    ".143331.",
    "14444441",
    "...33...",
    "........",
  ],
  [
    "..11111.",
    ".1777771",
    ".177771.",
    ".1777771",
    ".211111.",
    ".2......",
    ".2......",
    "111.....",
  ],
  [
    "11111111",
    "13333331",
    "13222231",
    "12322321",
    "12233221",
    "12322321",
    "13333331",
    "11111111",
  ],
  [
    "...11...",
    "..1221..",
    ".111111.",
    ".134431.",
    ".134431.",
    ".133331.",
    ".111111.",
    "...22...",
  ],
  [
    "..1111..",
    ".132231.",
    "13211231",
    "12133121",
    "12133121",
    "13211231",
    ".132231.",
    "..1111..",
  ],
  [
    "...11...",
    "..1771..",
    ".177771.",
    "17777771",
    "13333331",
    "13411241",
    "13312231",
    "11111111",
  ],
  [
    "...2....",
    "...24...",
    "...244..",
    "...2444.",
    "...2....",
    "13333331",
    ".122221.",
    "..1111..",
  ],
];
const palette = [
  "",
  "#181525",
  "#824834",
  "#e09849",
  "#ffe798",
  "#529cc5",
  "#87bf57",
  "#d24944",
  "#b5aec2",
  "#645c78",
];
const floors = [
  "#506e43",
  "#956346",
  "#68647b",
  "#995939",
  "#2c658a",
  "#c79d60",
  "#887264",
];
const lines = [
  "#749558",
  "#b47b54",
  "#91899a",
  "#bd784a",
  "#54a6b5",
  "#e4bd7c",
  "#aa9076",
];
const details = [
  "M2 4h1v2H2zM4 3h1v2H4zM11 11h2v1h-2z",
  "M3 6h3v1H3zM9 12h2v2H9z",
  "M0 0h16v1H0zM0 8h16v1H0zM7 1h1v7H7zM2 9h1v7H2z",
  "M0 1h16v1H0zM0 9h16v1H0zM2 5h6v1H2zM9 13h5v1H9z",
  "M1 4h5v1H1zM6 3h3v1H6zM8 11h5v1H8zM13 10h2v1h-2z",
  "M2 2h2v1H2zM9 9h4v1H9z",
  "M1 2h8v4H1zM6 9h9v4H6z",
];
export function StructureTile({ name }: { name: (typeof structures)[number] }) {
  switch (name) {
    case "Clear":
      return <path d="M3 3L13 13M3 13L13 3" stroke="#fff1d2" strokeWidth="2" />;
    case "Wall":
      return (
        <>
          <rect width="16" height="16" fill="#282537" />
          <path fill="#878198" d="M0 0h15v6H0zM0 8h7v5H0zM8 8h8v5H8z" />
          <path stroke="#cec3ba" d="M0 1h15M0 9h7M8 9h8" />
        </>
      );
    case "Door":
      return (
        <>
          <rect width="16" height="16" fill="#382338" />
          <path fill="#bf7346" d="M2 2h12v14H2z" />
          <path stroke="#75402e" d="M5 2v14M9 2v14" />
          <rect x="11" y="9" width="2" height="2" fill="#ffe584" />
        </>
      );
    case "Window":
      return (
        <>
          <StructureTile name="Wall" />
          <path
            fill="#9edbec"
            stroke="#352f45"
            d="M2 3h12v10H2zM8 3v10M2 8h12"
          />
        </>
      );
    case "Fence":
      return (
        <>
          <path
            fill="#d89858"
            stroke="#462a25"
            d="M0 6h16v5H0zM2 2h3v12H2zM11 2h3v12h-3z"
          />
        </>
      );
    case "Bridge":
      return (
        <>
          <FloorTile tile={3} />
          <path strokeWidth="2" stroke="#532f2a" d="M2 0v16M14 0v16" />
        </>
      );
    case "Stairs":
      return (
        <>
          {[0, 1, 2, 3].map((n) => (
            <rect
              key={n}
              y={4 * n}
              width="16"
              height="4"
              fill="#aaa1a3"
              stroke="#433c53"
            />
          ))}
        </>
      );
  }
}

export function FloorTile({ tile }: { tile: number }) {
  return (
    <>
      <rect width="16" height="16" fill={floors[tile]} />
      <path fill={lines[tile]} d={details[tile]} />
    </>
  );
}

// Trace connected tile centers so neighboring path and water cells share a bank.
function strips(rows: string[], tile: string) {
  const segments: string[] = [];
  rows.forEach((row, y) =>
    Array.from(row).forEach((v, x) => {
      if (v !== tile) return;
      const start = "M" + (x * 16 + 8) + " " + (y * 16 + 8);
      segments.push(start + "h" + (row[x + 1] === tile ? 16 : 0.01));
      if (rows[y + 1]?.[x] === tile) segments.push(start + "v16");
      if (
        tile === "4" &&
        row[x + 1] === tile &&
        rows[y + 1]?.slice(x, x + 2) === "44"
      )
        segments.push(start + "l16 16");
    }),
  );
  return segments.join("");
}
const illustrations: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(furnishings).map(([key, [file]]) => [key, file]),
  ),
  Table: "medium-table",
  Chair: "wood-chair",
  Tree: "canopy-v2",
  House: "roof-v2",
  Footbridge: "bridge",
  Flowers: "flowers",
};
// Reserve the artwork while it loads. Never paint a glyph behind transparent pixels.
function ObjectArtwork({
  asset,
  width,
  height,
  children,
}: {
  asset?: string;
  width: number;
  height: number;
  children: ReactNode;
}) {
  const url = useAdventureImage(asset);
  const [broken, setBroken] = useState<string>();
  if (!asset || url === null || (url && url === broken)) return children;
  if (!url) return null;
  return (
    <image
      href={url}
      width={width}
      height={height}
      preserveAspectRatio="xMidYMid meet"
      onError={() => setBroken(url)}
    />
  );
}

export function SpriteArt({
  sprite,
  symbol,
  image,
}: Pick<VisiblePiece, "sprite" | "symbol" | "image">) {
  if (image)
    return (
      <ObjectArtwork asset={image} width={8} height={8}>
        <SpriteArt sprite={sprite} symbol={symbol} />
      </ObjectArtwork>
    );
  if (sprite === "Custom")
    return (
      <g aria-hidden="true">
        <circle
          cx="4"
          cy="4"
          r="3.75"
          fill="#201d32"
          stroke="#ffda88"
          strokeWidth=".35"
        />
        <text
          x="4"
          y="4"
          textAnchor="middle"
          dy=".35em"
          fill="#fff1d2"
          fontFamily="system-ui, sans-serif"
          fontSize="5"
          fontWeight="bold"
          letterSpacing="0"
        >
          {symbol}
        </text>
      </g>
    );
  const file = illustrations[sprite];
  if (file)
    return (
      <image
        href={"/maps/" + file + ".png"}
        width="8"
        height="8"
        preserveAspectRatio="xMidYMid meet"
      />
    );
  const rows = atlas[sprites.indexOf(sprite)];
  return (
    <>
      {palette.map(
        (fill, n) =>
          n > 0 && (
            <path
              key={n}
              fill={fill}
              d={rows
                .map((row, y) =>
                  Array.from(row, (c, x) =>
                    c === String(n) ? "M" + x + " " + y + "h1v1h-1z" : "",
                  ).join(""),
                )
                .join("")}
            />
          ),
      )}
    </>
  );
}
// Source pixels: width, height and the borders to keep at the four sides.
// The repeating center avoids scaling wood grain, bolts or bridge posts.
const slices: Record<
  string,
  readonly [number, number, number, number, number, number]
> = {
  "medium-table": [143, 144, 26, 26, 37, 46],
  "small-bench": [144, 110, 48, 48, 28, 48],
  "medium-bench": [144, 76, 34, 34, 20, 27],
  "large-bench": [144, 42, 19, 19, 11, 15],
  bridge: [192, 130, 34, 34, 40, 40],
};

function ExtendedArt({
  file,
  width,
  height,
  unit,
}: {
  file: string;
  width: number;
  height: number;
  unit: number;
}) {
  const prefix = useId();
  const [w, h, left, right, top, bottom] = slices[file];
  // Shrink all borders uniformly if the piece is smaller than its corners.
  const scale = Math.min(
    unit,
    width / (left + right + 1),
    height / (top + bottom + 1),
  );
  function strips(source: number, target: number, start: number, end: number) {
    return [
      { offset: 0, length: start, at: 0, size: start * scale },
      {
        offset: start,
        length: source - start - end,
        at: start * scale,
        size: target - (start + end) * scale,
      },
      {
        offset: source - end,
        length: end,
        at: target - end * scale,
        size: end * scale,
      },
    ];
  }
  const columns = strips(w, width, left, right);
  return strips(h, height, top, bottom).map((row) =>
    columns.map((col) => {
      const id = prefix + "-" + col.offset + "-" + row.offset;
      return (
        <g key={id} transform={`translate(${col.at} ${row.at})`}>
          <defs>
            <pattern
              id={id}
              patternUnits="userSpaceOnUse"
              width={col.length * scale}
              height={row.length * scale}
              viewBox={`${col.offset} ${row.offset} ${col.length} ${row.length}`}
            >
              <image href={`/maps/${file}.png`} width={w} height={h} />
            </pattern>
          </defs>
          <rect width={col.size} height={row.size} fill={`url(#${id})`} />
        </g>
      );
    }),
  );
}

function PieceArt({ piece, symbol }: { piece: VisiblePiece; symbol: string }) {
  const { sprite, rotation } = piece;
  const file = illustrations[sprite];
  // Work in the object's unrotated frame, then turn around its center.
  const width = (rotation % 2 ? piece.h : piece.w) * 16;
  const height = (rotation % 2 ? piece.w : piece.h) * 16;
  const [baseW, baseH] = footprint(sprite === "Table" ? "MediumTable" : sprite);
  const extend =
    itemSizing(sprite) === "extend" &&
    (width !== baseW * 16 || height !== baseH * 16);
  const side = Math.min(width, height);
  return (
    <g
      opacity={piece.hidden ? 0.48 : 1}
      transform={`translate(${piece.w * 8} ${piece.h * 8}) rotate(${rotation * 90}) translate(${-width / 2} ${-height / 2})`}
    >
      <ObjectArtwork asset={piece.image} width={width} height={height}>
        {sprite === "Custom" ? (
          <g
            transform={`translate(${(width - side) / 2} ${(height - side) / 2}) scale(${side / 8})`}
          >
            <SpriteArt sprite={sprite} symbol={piece.symbol} />
          </g>
        ) : extend ? (
          <ExtendedArt
            file={file}
            width={width}
            height={height}
            unit={Math.min(
              (baseW * 16) / slices[file][0],
              (baseH * 16) / slices[file][1],
            )}
          />
        ) : file ? (
          <image
            href={`/maps/${file}.png`}
            width={width}
            height={height}
            preserveAspectRatio="xMidYMid meet"
          />
        ) : (
          <use
            href={symbol}
            transform={`translate(${(width - side) / 2} ${(height - side) / 2}) scale(${side / 8})`}
          />
        )}
      </ObjectArtwork>
    </g>
  );
}

function customSlot(piece: VisiblePiece) {
  return [piece.x, piece.y, piece.w, piece.h, piece.hidden].join(":");
}

export function Art({
  map,
  grid,
  coords,
  selected,
  cursor,
  animateHeroes = false,
  hoverLabels = false,
  showLocks = false,
}: {
  map: MapView;
  grid: boolean;
  coords: boolean;
  selected?: ReadonlySet<string>;
  cursor?: number[];
  animateHeroes?: boolean;
  hoverLabels?: boolean;
  showLocks?: boolean;
}) {
  // Transparent images take precedence over glyphs sharing their full footprint.
  // Keep the underlying pieces selectable and preserve their data when moving either one.
  const imageSlots = new Set(
    map.pieces.filter((p) => p.sprite === "Custom" && p.image).map(customSlot),
  );
  const markers = useRef<SVGGElement>(null);
  const previous = useRef(map);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = map;
    const svg = markers.current?.ownerSVGElement;
    if (!animateHeroes || !svg || before === map) return;
    for (const hero of map.pieces) {
      if (!hero.id.startsWith("hero")) continue;
      const from = before.pieces.find((p) => p.id === hero.id);
      if (!from || (from.x === hero.x && from.y === hero.y)) continue;
      // Animate both the sprite and its numbered marker. Reconnects, resets
      // and GM reveals can relocate a hero without a walkable route.
      const layers = svg.querySelectorAll<SVGGElement>(
        `[data-walker="${hero.id}"]`,
      );
      const path = heroPath(map, from, hero);
      if (
        !path ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        for (const layer of layers)
          for (const animation of layer.getAnimations()) animation.cancel();
        continue;
      }
      // A second click can reach the server before the first walk finishes.
      // Finish the remaining squares instead of jumping to the last target.
      const running = layers[0]?.getAnimations().at(-1)?.effect;
      const progress = running?.getComputedTiming().progress;
      let fraction = 0;
      let frames = path.map(({ x, y }) => ({
        transform: `translate(${x * 16}px, ${y * 16}px)`,
      }));
      if (running instanceof KeyframeEffect && progress != null) {
        const prior = running.getKeyframes();
        const step = progress * (prior.length - 1);
        fraction = step % 1;
        const remaining = prior.slice(Math.floor(step), -1);
        frames = remaining
          .map((frame) => ({ transform: String(frame.transform) }))
          .concat(frames);
      }
      const duration = Math.min(2200, (frames.length - 1) * 130);
      const delay = -(fraction * duration) / (frames.length - 1);
      for (const layer of layers) {
        for (const animation of layer.getAnimations()) animation.cancel();
        layer.animate(frames, { duration, delay, easing: "linear" });
      }
    }
  }, [map, animateHeroes]);
  function position(p: VisiblePiece) {
    return {
      "data-walker":
        animateHeroes && p.id.startsWith("hero") ? p.id : undefined,
      transform: `translate(${p.x * 16} ${p.y * 16})`,
    };
  }
  const prefix = useId().replace(/:/g, "");
  const ref = (k: string) => "#" + prefix + k;
  return (
    <>
      <defs>
        <filter
          id={prefix + "bend"}
          x="-30%"
          y="-30%"
          width="160%"
          height="160%"
        >
          <feGaussianBlur stdDeviation="5.5" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="15" intercept="-6" />
          </feComponentTransfer>
        </filter>
        {["grass", "path", "stone", "water"].map((name) => (
          <pattern
            key={name}
            id={prefix + name}
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            <image href={"/maps/" + name + ".png"} width="96" height="96" />
          </pattern>
        ))}
        {sprites
          .filter((sprite) => !illustrations[sprite])
          .map((sprite) => (
            <g key={sprite} id={prefix + sprite}>
              <SpriteArt sprite={sprite} />
            </g>
          ))}
        {floors.map((_, i) => (
          <g key={i} id={prefix + "f" + i}>
            <FloorTile tile={i} />
          </g>
        ))}
        {structures.map(
          (name, i) =>
            i > 0 && (
              <g key={name} id={prefix + "b" + i}>
                <StructureTile name={name} />
              </g>
            ),
        )}
        <pattern
          id={prefix + "grid"}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 16V0H16" fill="none" stroke="#171326" opacity=".16" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={"url(" + ref("grass") + ")"} />
      {map.ground.map((row, y) =>
        Array.from(row, (v, x) => {
          if (["0", "1", "4"].includes(v)) return null;
          return v === "2" ? (
            <rect
              key={x}
              x={x * 16}
              y={y * 16}
              width="16"
              height="16"
              fill={"url(" + ref("stone") + ")"}
            />
          ) : (
            <use key={x} x={x * 16} y={y * 16} href={ref("f" + v)} />
          );
        }),
      )}
      {["1", "4"].map((tile) => {
        const path = strips(map.ground, tile);
        if (!path) return null;
        return (
          <g
            key={tile}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {[true, false].map((bank) => {
              const key = "bank" + tile + Number(bank);
              return (
                <g key={key}>
                  <mask
                    id={prefix + key}
                    maskUnits="userSpaceOnUse"
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                  >
                    <g filter={"url(" + ref("bend") + ")"}>
                      <rect width="100%" height="100%" fill="transparent" />
                      <path
                        d={path}
                        stroke="white"
                        strokeWidth={bank ? (tile === "1" ? 20 : 22) : 17}
                      />
                    </g>
                  </mask>
                  <rect
                    width="100%"
                    height="100%"
                    mask={"url(" + ref(key) + ")"}
                    fill={
                      bank
                        ? tile === "1"
                          ? "#d2a767"
                          : "#96634a"
                        : "url(" + ref(tile === "1" ? "path" : "water") + ")"
                    }
                  />
                </g>
              );
            })}
          </g>
        );
      })}
      {map.build.map((row, y) =>
        Array.from(row, (v, x) =>
          v === "0" ? null : (
            <use key={x} href={ref("b" + v)} x={16 * x} y={16 * y} />
          ),
        ),
      )}
      {grid && (
        <rect width="100%" height="100%" fill={"url(" + ref("grid") + ")"} />
      )}
      {map.pieces.map((p) => (
        <g key={p.id} {...position(p)}>
          {(p.sprite !== "Custom" ||
            p.image ||
            !imageSlots.has(customSlot(p))) && (
            <PieceArt piece={p} symbol={ref(p.sprite)} />
          )}
        </g>
      ))}
      {coords && (
        <g
          fontSize="5"
          fill="white"
          stroke="#141323"
          strokeWidth="1"
          paintOrder="stroke"
        >
          {Array.from({ length: map.width }, (_, x) => (
            <text key={x} x={x * 16 + 6} y="5">
              {column(x)}
            </text>
          ))}
          {map.ground.map((_, y) => (
            <text key={y} x="1" y={y * 16 + 13}>
              {y + 1}
            </text>
          ))}
        </g>
      )}
      {cursor && (
        <rect
          className="grid-cursor"
          x={cursor[0] * 16 + 0.5}
          y={cursor[1] * 16 + 0.5}
          width="15"
          height="15"
          stroke="white"
          fill="none"
        />
      )}
      {/* Draw markers above all artwork, including other pieces on the same square. */}
      <g pointerEvents="none" ref={markers}>
        {map.pieces.map((p) => {
          const hero = p.id.startsWith("hero");
          const active = selected?.has(p.id);
          // Guest projections mark other pieces immovable regardless of their authored setting.
          const fixed = showLocks && !hero && !p.movable;
          if (!hero && !active && !p.mine && !p.hidden && !fixed) return null;
          return (
            <g key={p.id} {...position(p)}>
              {(p.mine || active) && (
                <rect
                  x=".5"
                  y=".5"
                  width={16 * p.w - 1}
                  height={16 * p.h - 1}
                  fill="none"
                  stroke={active ? "#fff17b" : "#62fff0"}
                />
              )}
              {hero && (
                <text
                  x="15"
                  y="15"
                  textAnchor="end"
                  fontSize="7"
                  fontWeight="bold"
                  fill="white"
                  stroke="#171326"
                  strokeWidth="2"
                  paintOrder="stroke"
                >
                  {Number(p.id.slice(4)) + 1}
                </text>
              )}
              {p.hidden && (
                <g className="hidden-piece-marker">
                  <rect
                    x="1.5"
                    y="1.5"
                    width={16 * p.w - 3}
                    height={16 * p.h - 3}
                    fill="none"
                    stroke="#ed9eff"
                    strokeDasharray="2 1"
                  />
                  <g
                    shapeRendering="geometricPrecision"
                    transform="translate(.5 .5)"
                  >
                    <rect width="7" height="7" rx="1.5" fill="#211733" />
                    <path
                      d="M.8 3.5Q3.5 -.3 6.2 3.5Q3.5 7.3 .8 3.5Z M1 1L6 6"
                      fill="none"
                      stroke="#f8cbff"
                      strokeWidth=".8"
                    />
                  </g>
                </g>
              )}
              {fixed && (
                <g
                  className="fixed-piece-marker"
                  transform={`translate(${16 * p.w - 7.5} .5)`}
                  shapeRendering="geometricPrecision"
                >
                  <rect width="7" height="7" rx="1.5" fill="#211733" />
                  <path
                    d="M2 3.5V2.6a1.5 1.5 0 0 1 3 0v.9"
                    fill="none"
                    stroke="#ffda88"
                    strokeWidth=".85"
                  />
                  <rect
                    x="1.2"
                    y="3"
                    width="4.6"
                    height="3.2"
                    rx=".6"
                    fill="#ffda88"
                  />
                  <path d="M3.5 4v1.3" stroke="#211733" strokeWidth=".8" />
                </g>
              )}
            </g>
          );
        })}
      </g>
      {/* Keep hit areas above the grid and match the selection order, including transparent sprite pixels. */}
      {hoverLabels &&
        map.pieces.map((piece) => (
          <rect
            key={piece.id}
            x={piece.x * 16}
            y={piece.y * 16}
            width={piece.w * 16}
            height={piece.h * 16}
            fill="transparent"
            pointerEvents="all"
          >
            <title>
              {[piece.name, mapDescription(piece)].filter(Boolean).join(" — ")}
            </title>
          </rect>
        ))}
    </>
  );
}
export function column(x: number): string {
  return (
    (x >= 26 ? column(Math.floor(x / 26) - 1) : "") +
    String.fromCharCode(65 + (x % 26))
  );
}
