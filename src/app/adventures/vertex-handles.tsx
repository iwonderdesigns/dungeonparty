import { useRef, type PointerEvent } from "react";
import type { Point } from "../../contracts/fog";

type Drag = { pointer: number; start: Point; origin: Point };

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
    const canvas = e.currentTarget.parentElement!;
    const x = Math.round(d.origin.x + mouse.x - d.start.x);
    const y = Math.round(d.origin.y + mouse.y - d.start.y);
    move(
      i,
      {
        x: Math.max(0, Math.min(2480, canvas.clientWidth, x)),
        y: Math.max(0, Math.min(4840, canvas.clientHeight, y)),
      },
      finish,
    );
    if (finish) drag.current = null;
  }
  return points.map((p, i) => (
    <button
      type="button"
      className="fog-vertex"
      key={i}
      aria-label={`Corner ${i + 1}`}
      aria-pressed={selected === i}
      // eslint-disable-next-line no-restricted-syntax -- positioned on the map
      title="Drag to move · Delete to remove"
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
      onKeyDown={(e) => {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          if (!e.repeat && !drag.current) remove(i);
        }
      }}
    />
  ));
}
