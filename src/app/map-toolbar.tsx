import { DotsSixIcon } from "@phosphor-icons/react/dist/csr/DotsSix";
import {
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { IconButton } from "./icon-button";

// Remember one spot per browser, as a share of the free space on each axis.
// It then fits every map size without measuring again.
const key = "map:toolbar";
const listeners = new Set<() => void>();
let place: string | null | undefined;
function read() {
  if (place === undefined)
    try {
      place = localStorage.getItem(key);
    } catch {
      place = null;
    }
  return place;
}
function show(next: string | null) {
  place = next;
  for (const listener of listeners) listener();
}
function save() {
  try {
    if (place) localStorage.setItem(key, place);
    else localStorage.removeItem(key);
  } catch {
    // Keep the spot for this visit when browser storage is disabled.
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function parse(stored: string | null) {
  const [x, y] = (stored ?? "").split(",").map(Number);
  const valid = [x, y].every((n) => n >= 0 && n <= 1);
  return stored && valid ? { x, y } : undefined;
}

export function MapToolbar({
  movable,
  children,
}: {
  movable: boolean;
  children: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number }>(
    undefined,
  );
  const stored = parse(useSyncExternalStore(subscribe, read, () => null));
  const spot = movable ? stored : undefined;
  function corner() {
    const box = bar.current!.getBoundingClientRect();
    const stage = bar.current!.parentElement!.getBoundingClientRect();
    return { left: box.left - stage.left, top: box.top - stage.top };
  }
  function moveTo(left: number, top: number) {
    const el = bar.current!;
    const stage = el.parentElement!;
    const style = getComputedStyle(el);
    const inset = parseFloat(style.getPropertyValue("--inset"));
    // Stay below the scene menu and Expand, which would cover the grip.
    const clear = parseFloat(style.getPropertyValue("--clear-top"));
    const share = (offset: number, free: number) =>
      free > 0 ? Math.min(1, Math.max(0, offset / free)) : 0;
    show(
      [
        share(left - inset, stage.clientWidth - el.offsetWidth - 2 * inset),
        share(
          top - clear,
          stage.clientHeight - el.offsetHeight - clear - inset,
        ),
      ].join(),
    );
  }
  function reset() {
    show(null);
    save();
  }
  return (
    <div
      ref={bar}
      className="dock brushes"
      role="group"
      aria-label="Map tools"
      data-moved={!!spot || undefined}
      style={
        spot && ({ "--spot-x": spot.x, "--spot-y": spot.y } as CSSProperties)
      }
    >
      {movable && (
        <IconButton
          className="toolbar-grip"
          label="Move toolbar"
          info="Drag, or use the arrow keys, to move the toolbar. Double-click or press Home to put it back"
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            // Dragging replaces the button's own press and hold tooltip.
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, ...corner() };
          }}
          onPointerMove={(e) => {
            const from = drag.current;
            if (!from) return;
            const dx = e.clientX - from.x,
              dy = e.clientY - from.y;
            if (dx || dy) moveTo(from.left + dx, from.top + dy);
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
            save();
          }}
          onDoubleClick={reset}
          onKeyDown={(e) => {
            const step = {
              ArrowLeft: [-16, 0],
              ArrowRight: [16, 0],
              ArrowUp: [0, -16],
              ArrowDown: [0, 16],
            }[e.key];
            if (!step && e.key !== "Home") return;
            e.preventDefault();
            if (!step) return reset();
            const { left, top } = corner();
            moveTo(left + step[0], top + step[1]);
            save();
          }}
        >
          <DotsSixIcon />
        </IconButton>
      )}
      {children}
    </div>
  );
}
