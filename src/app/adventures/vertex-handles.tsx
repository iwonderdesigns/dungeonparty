import { useRef, type PointerEvent } from "react";
import type { Point } from "../../contracts/fog";

type Drag = { pointer: number; start: Point; origin: Point; target?: Point };

// Project onto the nearest of eight rays from the preceding corner. Bound
// both diagonal components together so the angle survives at the map edge.
export function regionCorner(
  target: Point,
  width: number,
  height: number,
  anchor?: Point,
): Point {
  const right = Math.min(width, 2480);
  const bottom = Math.min(height, 4840);
  const x = Math.max(0, Math.min(right, Math.round(target.x)));
  const y = Math.max(0, Math.min(bottom, Math.round(target.y)));
  if (!anchor) return { x, y };
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const threshold = Math.SQRT2 - 1; // tan(22.5°)
  if (Math.abs(dy) <= Math.abs(dx) * threshold) return { x, y: anchor.y };
  if (Math.abs(dx) <= Math.abs(dy) * threshold) return { x: anchor.x, y };
  const length = Math.min(
    Math.round((Math.abs(dx) + Math.abs(dy)) / 2),
    dx < 0 ? anchor.x : right - anchor.x,
    dy < 0 ? anchor.y : bottom - anchor.y,
  );
  return {
    x: anchor.x + Math.sign(dx) * length,
    y: anchor.y + Math.sign(dy) * length,
  };
}

export function VertexHandles({
  points,
  zoom,
  selected,
  select,
  move,
  remove,
  cancel,
}: {
  points: Point[];
  zoom: number;
  selected?: number;
  select: (i: number) => void;
  move: (i: number, point: Point, finish: boolean) => void;
  remove: (i: number) => void;
  cancel: () => void;
}) {
  const drag = useRef<Drag | null>(null);
  function position(e: PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.parentElement!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
    };
  }
  function update(
    e: PointerEvent<HTMLButtonElement>,
    i: number,
    finish: boolean,
  ) {
    const d = drag.current;
    if (d?.pointer !== e.pointerId) return;
    const mouse = position(e);
    const target = {
      x: d.origin.x + mouse.x - d.start.x,
      y: d.origin.y + mouse.y - d.start.y,
    };
    // Selecting a handle with Shift alone should not move it.
    if (
      d.target ||
      Math.round(target.x) !== d.origin.x ||
      Math.round(target.y) !== d.origin.y
    ) {
      d.target = target;
      preview(e.currentTarget, i, e.shiftKey, finish);
    }
    if (finish) drag.current = null;
  }
  function preview(
    handle: HTMLButtonElement,
    i: number,
    shift: boolean,
    finish = false,
  ) {
    const d = drag.current;
    if (!d?.target) return;
    const canvas = handle.parentElement!;
    const anchor = shift && points.length > 1 ? points.at(i - 1) : undefined;
    const next = regionCorner(
      d.target,
      canvas.clientWidth,
      canvas.clientHeight,
      anchor,
    );
    const duplicate = points.some(
      (p, n) => n !== i && p.x === next.x && p.y === next.y,
    );
    move(i, duplicate ? d.origin : next, finish);
  }
  return points.map((p, i) => (
    <button
      type="button"
      className="fog-vertex"
      key={i}
      aria-label={`Corner ${i + 1}`}
      aria-pressed={selected === i}
      // eslint-disable-next-line no-restricted-syntax -- positioned on the map
      title="Drag to move · Shift to snap to 45° increments · Delete to remove"
      style={{
        left: p.x,
        top: p.y,
        transform: `translate(-50%,-50%) scale(${1 / zoom})`,
      }}
      onClick={(e) => {
        e.stopPropagation();
        select(i);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({ preventScroll: true });
        drag.current = { pointer: e.pointerId, start: position(e), origin: p };
        select(i);
      }}
      onPointerMove={(e) => update(e, i, false)}
      onPointerUp={(e) => update(e, i, true)}
      onLostPointerCapture={(e) => {
        if (drag.current?.pointer === e.pointerId) {
          drag.current = null;
          cancel();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Shift") preview(e.currentTarget, i, false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Shift" && !e.repeat) preview(e.currentTarget, i, true);
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          if (!e.repeat && !drag.current) remove(i);
        }
      }}
    />
  ));
}
