import { useId } from "react";
import type { AtlasView, Point } from "../contracts/fog";
import { polygonPoints } from "../engine/fog";

export function AtlasLayer({
  map,
  shade,
  editor,
  vertices,
  thumbnail = false,
}: {
  map: AtlasView;
  shade?: "player" | "gm";
  editor?: { selected?: number; select?: (index: number) => void };
  vertices?: Point[];
  thumbnail?: boolean;
}) {
  const mask = useId();
  const selected = editor?.selected;
  return (
    <>
      {shade && !!map.controls?.length && (
        <>
          <defs>
            <mask
              id={mask}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="100%"
              height="100%"
            >
              <rect width="100%" height="100%" fill="white" />
              {map.controls?.map(
                (r, i) =>
                  r.visible && (
                    <polygon
                      key={i}
                      points={polygonPoints(r.polygon)}
                      fillRule="evenodd"
                      fill="black"
                    />
                  ),
              )}
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="#171627"
            opacity={shade === "gm" ? 0.66 : 1}
            mask={`url(#${mask})`}
          />
        </>
      )}
      {shade === "gm" &&
        map.controls?.map((r, i) => (
          <g key={i}>
            <polygon
              points={polygonPoints(r.polygon)}
              stroke={
                i === selected ? "#ffce79" : r.visible ? "#80ffe0" : "#e3d9ff"
              }
              strokeWidth={i === selected ? 5 : 2}
              strokeDasharray={editor || r.visible ? undefined : "8 5"}
              fillRule="evenodd"
              className={editor?.select ? "fog-region" : undefined}
              onClick={
                editor?.select
                  ? (e) => {
                      e.stopPropagation();
                      editor.select?.(i);
                    }
                  : undefined
              }
              fill="none"
            />
            {!editor && !thumbnail && (
              <>
                <circle
                  cx={r.polygon[0].x}
                  cy={r.polygon[0].y}
                  r="13"
                  fill="#28203b"
                  stroke="#ffce79"
                />
                <text
                  x={r.polygon[0].x}
                  y={r.polygon[0].y + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fill="#fff"
                >
                  {i + 1}
                </text>
              </>
            )}
          </g>
        ))}
      {map.paths.map(([a, b], i) => (
        <line
          key={i}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke="#ffce79"
          strokeWidth={thumbnail ? 12 : 4}
          strokeDasharray="10 4"
        />
      ))}
      {map.pins.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <title>{p.name}</title>
          {thumbnail ? (
            <circle
              r={p.current ? 34 : 21}
              fill={p.current ? "#ffce79" : "#8ee3cc"}
            />
          ) : (
            <>
              <rect
                x="-72"
                y="-18"
                width="144"
                height="36"
                rx="9"
                stroke="#ffce79"
                strokeWidth="2"
                fill={p.current ? "#934628" : "#242239"}
              />
              <text
                textAnchor="middle"
                y="5"
                fill="#fff1d2"
                fontSize="14"
                fontWeight="bold"
              >
                {p.name.length > 15 ? p.name.slice(0, 14) + "…" : p.name}
              </text>
            </>
          )}
        </g>
      ))}
      {vertices && (
        <g stroke="#ffe196" strokeWidth="3">
          <polygon
            fill="#65eed74d"
            strokeDasharray="6 3"
            points={polygonPoints(vertices)}
          />
        </g>
      )}
    </>
  );
}
