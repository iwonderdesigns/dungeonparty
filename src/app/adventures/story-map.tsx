import { StoryRoutes } from "./story-routes";
import {
  useStoryBackground,
  type BackgroundRequest,
} from "./use-story-background";
import { useMapNavigation } from "../map-navigation";
import { MinusIcon } from "@phosphor-icons/react/dist/csr/Minus";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { IconButton } from "../icon-button";
import { ArrowUUpLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowUUpLeft";
import { ArrowUUpRightIcon } from "@phosphor-icons/react/dist/csr/ArrowUUpRight";
import { MapPinPlusIcon } from "@phosphor-icons/react/dist/csr/MapPinPlus";
import { PathIcon } from "@phosphor-icons/react/dist/csr/Path";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  blankScene,
  type Draft,
  type SceneDraft,
} from "../../contracts/adventure";

import { useFogEditor } from "./fog-editor";
import type { Point, Region } from "../../contracts/fog";
import { positions, mapSize } from "../../engine/fog";
type Mode = "select" | "place" | "connect";

export default function StoryMap({
  background,
  changeBackground,
  changeRegions,
  draft,
  undo,
  redo,
  selected,
  select,
  reached,
  inspector,
  routeEditor,
  commit,
  open,
}: {
  background: BackgroundRequest;
  changeBackground: (id?: string) => void;
  changeRegions: (regions: Region[]) => void;
  draft: Draft;
  undo: () => void;
  redo: () => void;
  selected: string;
  select: (id: string) => void;
  reached: Set<string>;
  routeEditor: (
    scene: SceneDraft,
    index: number,
    close: () => void,
  ) => ReactNode;
  inspector: (scene: SceneDraft) => ReactNode;
  commit: () => void;
  open: (id: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { art, upload, uploading, error, reset } = useStoryBackground(
    draft.storyBackground,
    background,
    changeBackground,
  );
  const [warning, warn] = useState("");
  const [mode, setMode] = useState<Mode>("select");
  const [route, drawRoute] = useState<{
    pointer: number;
    source: string;
    start: Point;
    end: Point;
    target?: string;
  }>();
  const [moving, move] = useState<Point & { id: string }>();
  const drag = useRef<
    (Point & { id: string; start: Point; moved: boolean }) | null
  >(null);
  const { scenes } = draft;
  const current =
    scenes.find((s) => s.id === selected) ??
    scenes.find((s) => s.id === draft.entry) ??
    scenes[0];
  const [exitIndex, setExitIndex] = useState<number>();
  const activeExit =
    exitIndex === undefined ? undefined : current.exits[exitIndex];
  function selectScene(id: string) {
    setExitIndex(undefined);
    select(id);
  }
  const { scroll, zoom, setZoom, space } = useMapNavigation(0.05, 4);
  const fog = useFogEditor(draft, current.id, zoom, changeRegions);
  const pan = useRef<
    (Point & { left: number; top: number; pointer: number }) | null
  >(null);
  const canvas = useRef<HTMLDivElement>(null);
  const initialPin = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const pin = initialPin.current;
    const viewport = pin?.closest(".story-atlas-scroll");
    if (pin && viewport) {
      viewport.scrollLeft = pin.offsetLeft - viewport.clientWidth / 2;
      viewport.scrollTop = pin.offsetTop - viewport.clientHeight / 2;
    }
  }, []);
  const points = positions(scenes);
  const { width, height } = mapSize(points, draft.regions ?? [], art);
  if (moving) points.set(moving.id, moving);
  function mapPoint(e: { clientX: number; clientY: number }) {
    const rect = canvas.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
    };
  }
  function bound(x: number, y: number) {
    // The canvas can grow beyond its content bounds when the panel stretches.
    const right = Math.min(2480, canvas.current?.clientWidth ?? width);
    const bottom = Math.min(4840, canvas.current?.clientHeight ?? height);
    return {
      x: Math.max(80, Math.min(right - 80, Math.round(x))),
      y: Math.max(40, Math.min(bottom - 40, Math.round(y))),
    };
  }
  function place(s: SceneDraft, p: Point) {
    for (const [id, q] of points) {
      if (
        id !== s.id &&
        Math.abs(p.x - q.x) < 150 &&
        Math.abs(p.y - q.y) < 66
      ) {
        warn("Leave space between scenes. Try another spot.");
        return;
      }
    }
    warn("");
    for (const other of scenes) other.storyPosition ??= points.get(other.id);
    if (!scenes.includes(s)) scenes.push(s);
    s.storyPosition = p;
    selectScene(s.id);
    setMode("select");
    commit();
  }
  function connect(source: SceneDraft, target: SceneDraft) {
    if (source.id === target.id || source.ending || source.exits.length >= 100)
      return;
    source.exits.push({
      label: (
        "Go to " + (target.name || "scene " + (scenes.indexOf(target) + 1))
      ).slice(0, 1800),
      to: target.id,
      when: "",
    });
    warn("");
    selectScene(source.id);
    commit();
  }
  function choose(s: SceneDraft) {
    if (mode === "connect") connect(current, s);
    else selectScene(s.id);
    setMode("select");
  }
  function routeTarget(x: number, y: number, source: string) {
    // Pointer capture keeps events on the handle even over a different pin.
    const pin = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>(".story-atlas-pin");
    if (!pin || !canvas.current?.contains(pin)) return;
    return scenes.find((s) => s.id === pin.dataset.scene && s.id !== source);
  }
  function handleEvents(s: SceneDraft): React.HTMLAttributes<HTMLSpanElement> {
    return {
      onPointerDown: (e) => {
        e.stopPropagation();
        if (e.button !== 0 || !e.isPrimary) return;
        drag.current = null;
        e.currentTarget.parentElement?.focus({
          preventScroll: true,
        });
        e.currentTarget.setPointerCapture(e.pointerId);
        const start = mapPoint(e);
        drawRoute({
          source: s.id,
          pointer: e.pointerId,
          start,
          end: start,
        });
      },
      onPointerMove: (e) => {
        if (route?.pointer !== e.pointerId || route.source !== s.id) return;
        drawRoute({
          ...route,
          end: mapPoint(e),
          target: routeTarget(e.clientX, e.clientY, s.id)?.id,
        });
      },
      onLostPointerCapture: () => drawRoute(undefined),
      onPointerUp: (e) => {
        if (route?.pointer !== e.pointerId || route.source !== s.id) return;
        const target = routeTarget(e.clientX, e.clientY, s.id);
        drawRoute(undefined);
        if (target) connect(s, target);
      },
    };
  }
  function status(s: SceneDraft) {
    return !reached.has(s.id)
      ? "Disconnected"
      : s.ending
        ? "Ending"
        : s.id === draft.entry
          ? "Start"
          : !s.exits.length
            ? "Missing route"
            : "Scene";
  }
  return (
    <>
      <div role="group" aria-label="Story map tools" className="story-tools">
        {!fog.drawing && !fog.preview && (
          <>
            <IconButton
              label="Undo"
              onClick={() => {
                setExitIndex(undefined);
                undo();
              }}
            >
              <ArrowUUpLeftIcon />
            </IconButton>
            <IconButton
              label="Redo"
              onClick={() => {
                setExitIndex(undefined);
                redo();
              }}
            >
              <ArrowUUpRightIcon />
            </IconButton>
            <span className="tool-divider" aria-hidden="true" />
          </>
        )}
        {!fog.active && (
          <>
            <IconButton
              label="Place scene"
              info="Place scene · Choose a spot on the map"
              aria-pressed={mode === "place"}
              disabled={scenes.length >= 100}
              onClick={() => {
                setExitIndex(undefined);
                setMode(mode === "place" ? "select" : "place");
              }}
            >
              <MapPinPlusIcon />
            </IconButton>
            <IconButton
              label="Connect route"
              info="Connect route · Select a destination"
              aria-pressed={mode === "connect"}
              disabled={current.ending || current.exits.length >= 100}
              onClick={() => {
                setExitIndex(undefined);
                setMode(mode === "connect" ? "select" : "connect");
              }}
            >
              <PathIcon />
            </IconButton>
            <span className="tool-divider" aria-hidden="true" />
          </>
        )}
        <button
          aria-pressed={fog.active}
          onClick={() => {
            setMode("select");
            warn("");
            setExitIndex(undefined);
            fog.toggle();
          }}
        >
          Fog of war
        </button>
        {fog.active && !fog.preview && !fog.drawing && (
          <button
            className="gold"
            disabled={(draft.regions?.length ?? 0) >= 100}
            onClick={fog.newRegion}
          >
            New region
          </button>
        )}
        <IconButton
          label="Zoom out"
          disabled={zoom <= 0.05}
          onClick={() => setZoom(zoom / 1.25, true)}
        >
          <MinusIcon />
        </IconButton>
        <button
          className="story-zoom"
          aria-label="Reset zoom to 100%"
          title="Reset zoom to 100%"
          onClick={() => setZoom(1, true)}
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          disabled={zoom >= 4}
          onClick={() => setZoom(zoom * 1.25, true)}
        >
          <PlusIcon />
        </IconButton>
        <button
          title="Fit the whole story map"
          onClick={() => {
            const panel = scroll.current!,
              map = canvas.current!;
            setZoom(
              Math.min(
                1,
                panel.clientWidth / map.clientWidth,
                panel.clientHeight / map.clientHeight,
              ),
            );
            panel.scrollTo(0, 0);
          }}
        >
          Fit map
        </button>
        <span className="tool-divider" aria-hidden="true" />
        {!fog.active && (
          <>
            <input
              ref={fileInput}
              type="file"
              hidden
              aria-label="Story map background"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (file) void upload(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              title="PNG, JPEG or WebP up to 4 MB"
              onClick={() => fileInput.current?.click()}
            >
              {uploading
                ? "Uploading…"
                : draft.storyBackground
                  ? "Replace background"
                  : "Upload background"}
            </button>
            {draft.storyBackground && (
              <button type="button" disabled={uploading} onClick={reset}>
                Reset background
              </button>
            )}
          </>
        )}
        {mode === "place" && (
          <button
            disabled={scenes.length >= 100}
            onClick={() => {
              const scene = blankScene("Scene " + (scenes.length + 1));
              const spot = positions([...scenes, scene]).get(scene.id)!;
              place(scene, spot);
              requestAnimationFrame(() => initialPin.current?.focus());
            }}
          >
            Use next free spot
          </button>
        )}
        {mode !== "select" && (
          <IconButton label="Cancel" onClick={() => setMode("select")}>
            <XIcon />
          </IconButton>
        )}
        <span role="status">
          {fog.active
            ? fog.preview
              ? "Space + drag to pan the map."
              : fog.drawing
                ? "Click to add corners. Finish or cancel before switching regions."
                : draft.regions?.length
                  ? "Click a region or its number to edit it. Gold marks your selection."
                  : "Choose New region to start drawing."
            : mode === "place"
              ? "Click open ground to add a scene."
              : mode === "connect"
                ? "Choose a destination from " + current.name + "."
                : "Select an arrow for route details. Drag a scene to move it or a handle to connect it."}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {warning && <p role="alert">{warning}</p>}
      <div className="story-workspace">
        <div
          className="story-atlas-scroll"
          ref={scroll}
          data-panning={space}
          onPointerDownCapture={(e) => {
            if (!space || e.button !== 0 || !e.isPrimary) return;
            e.stopPropagation();
            e.preventDefault();
            const panel = e.currentTarget;
            panel.setPointerCapture(e.pointerId);
            pan.current = {
              pointer: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              left: panel.scrollLeft,
              top: panel.scrollTop,
            };
          }}
          onPointerMove={(e) => {
            const start = pan.current;
            if (start?.pointer !== e.pointerId) return;
            e.currentTarget.scrollTo(
              start.left + start.x - e.clientX,
              start.top + start.y - e.clientY,
            );
          }}
          onLostPointerCapture={() => {
            pan.current = null;
          }}
        >
          <div
            className="story-extent"
            style={{
              width: `calc(max(100cqw, ${width}px) * ${zoom})`,
              height: `calc(max(100cqh, ${height}px) * ${zoom})`,
            }}
          >
            <div
              ref={canvas}
              className="story-atlas"
              data-background={
                draft.storyBackground
                  ? art
                    ? "custom"
                    : "placeholder"
                  : "default"
              }
              style={{
                width: `max(100cqw, ${width}px)`,
                height: `max(100cqh, ${height}px)`,
                transform: `scale(${zoom})`,
                ...(art && {
                  backgroundImage: `url("${art.url}")`,
                  backgroundSize: `${art.width}px ${art.height}px`,
                  backgroundRepeat: "no-repeat",
                }),
                cursor:
                  mode === "place" || fog.drawing ? "crosshair" : "default",
              }}
              onClick={(e) => {
                if (fog.active) return fog.add(mapPoint(e));
                if (
                  mode !== "place" ||
                  e.target !== e.currentTarget ||
                  scenes.length >= 100
                )
                  return;
                const point = mapPoint(e);
                const scene = blankScene("Scene " + (scenes.length + 1));

                place(scene, bound(point.x, point.y));
              }}
            >
              <svg
                aria-hidden={fog.active || mode !== "select"}
                width="100%"
                height="100%"
              >
                <defs>
                  {["route-tip", "selected-tip"].map((id) => (
                    <marker
                      key={id}
                      id={id}
                      viewBox="0 0 10 10"
                      refX="9"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto"
                    >
                      <path
                        fill={id === "selected-tip" ? "#006055" : "#672e22"}
                        d="M0 0L10 5L0 10Z"
                      />
                    </marker>
                  ))}
                </defs>
                {fog.active ? (
                  fog.layer
                ) : (
                  <StoryRoutes
                    draft={draft}
                    points={points}
                    active={activeExit}
                    selectable={
                      mode === "select" && !space && !route && !moving
                    }
                    onSelect={(source, index) => {
                      select(source);
                      setExitIndex(index);
                    }}
                  />
                )}
                {route && (
                  <line
                    x1={route.start.x}
                    y1={route.start.y}
                    x2={route.end.x}
                    y2={route.end.y}
                    stroke={route.target ? "#076452" : "#672e22"}
                    strokeWidth="3"
                    strokeDasharray="7 4"
                    markerEnd="url(#route-tip)"
                  />
                )}
              </svg>
              {fog.handles}
              {!fog.active &&
                scenes.map((s, i) => {
                  const p = points.get(s.id)!;
                  return (
                    <button
                      key={s.id}
                      ref={s === current ? initialPin : undefined}
                      className="story-atlas-pin"
                      data-scene={s.id}
                      data-target={route?.target === s.id}
                      data-linking={route?.source === s.id}
                      style={{ left: p.x, top: p.y }}
                      title={s.name}
                      aria-pressed={!activeExit && s === current}
                      onClick={(e) => {
                        if (!e.detail || !drag.current?.moved) choose(s);
                        drag.current = null;
                      }}
                      onPointerDown={(e) => {
                        drag.current = null;
                        if (mode !== "select" || e.button !== 0) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = {
                          id: s.id,
                          ...mapPoint(e),
                          start: p,
                          moved: false,
                        };
                      }}
                      onPointerMove={(e) => {
                        const d = drag.current;
                        if (
                          !d ||
                          d.id !== s.id ||
                          !e.currentTarget.hasPointerCapture(e.pointerId)
                        )
                          return;
                        const point = mapPoint(e);
                        const dx = point.x - d.x,
                          dy = point.y - d.y;
                        if (Math.hypot(dx, dy) * zoom < 4 && !d.moved) return;
                        d.moved = true;
                        move({
                          id: s.id,
                          ...bound(d.start.x + dx, d.start.y + dy),
                        });
                      }}
                      onPointerCancel={() => {
                        drag.current = null;
                        move(undefined);
                      }}
                      onPointerUp={(e) => {
                        const d = drag.current;
                        const point = mapPoint(e);
                        if (d?.moved && d.id === s.id)
                          place(
                            s,
                            bound(
                              d.start.x + point.x - d.x,
                              d.start.y + point.y - d.y,
                            ),
                          );
                        move(undefined);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") drawRoute(undefined);
                        const delta: Record<string, number[]> = {
                          ArrowLeft: [-10, 0],
                          ArrowRight: [10, 0],
                          ArrowUp: [0, -10],
                          ArrowDown: [0, 10],
                        };
                        if (delta[e.key] && mode === "select") {
                          e.preventDefault();
                          const [dx, dy] = delta[e.key];
                          place(s, bound(p.x + dx, p.y + dy));
                        }
                      }}
                    >
                      <span>
                        {i + 1} · {status(s)}
                      </span>
                      <strong>{s.name || "Untitled"}</strong>
                      {mode === "select" &&
                        !s.ending &&
                        s.exits.length < 100 &&
                        ["top", "right", "bottom", "left"].map((side) => (
                          <span
                            key={side}
                            className="route-handle"
                            data-side={side}
                            aria-hidden="true"
                            title="Drag to another scene to connect a route"
                            onClick={(e) => e.stopPropagation()}
                            {...handleEvents(s)}
                          />
                        ))}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
        <aside
          className="story-inspector"
          aria-label={
            fog.active
              ? "Fog of war"
              : activeExit
                ? "Selected route"
                : "Selected scene"
          }
          key={
            fog.active
              ? `fog-${fog.index}-${fog.drawing ?? "view"}`
              : current.id + ":" + (exitIndex ?? "scene")
          }
        >
          {fog.active ? (
            fog.panel
          ) : activeExit && exitIndex !== undefined ? (
            <>
              <div className="story-inspector-heading">
                <strong>Route details</strong>
                <button onClick={() => selectScene(current.id)}>
                  View source
                </button>
              </div>
              <p>
                From {current.name || "Untitled"} · Scene{" "}
                {scenes.indexOf(current) + 1}
              </p>
              {routeEditor(current, exitIndex, () => setExitIndex(undefined))}
            </>
          ) : (
            <>
              <div className="story-inspector-heading">
                <strong>
                  Scene {scenes.indexOf(current) + 1} · {status(current)}
                </strong>
                <button onClick={() => open(current.id)}>Full editor</button>
              </div>
              {inspector(current)}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
