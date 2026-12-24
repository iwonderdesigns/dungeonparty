import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { showHint } from "../hint";
import type { Draft, SceneDraft } from "../../contracts/adventure";
import type { Point } from "../../contracts/fog";

function routePath(a: Point, b: Point, lane: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (!length) {
    const depth = (a.y < 100 ? 1 : -1) * (90 + 48 * lane);
    return `M${a.x - 32} ${a.y} c-75 ${depth} 139 ${depth} 64 ${Math.sign(depth) * 34}`;
  }

  // Offset perpendicular to travel so the reverse direction bends away.
  const bend = lane * 80;
  const cx = dx / 2 - (bend * dy) / length;
  const cy = dy / 2 + (bend * dx) / length;
  // Trim the quadratic at the destination pin, leaving room for its outline.
  const at = (t: number) => ({
    x: 2 * (1 - t) * t * cx + t * t * dx,
    y: 2 * (1 - t) * t * cy + t * t * dy,
  });
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 14; i++) {
    const t = (lo + hi) / 2;
    const p = at(t);
    if (Math.abs(dx - p.x) < 75 && Math.abs(dy - p.y) < 33) hi = t;
    else lo = t;
  }
  const end = at(lo);
  return `M${a.x} ${a.y} Q${a.x + lo * cx} ${a.y + lo * cy} ${a.x + end.x} ${a.y + end.y}`;
}

export function StoryRoutes({
  draft: { scenes, things },
  points,
  active,
  selectable,
  onSelect,
}: {
  draft: Draft;
  points: Map<string, Point>;
  active?: SceneDraft["exits"][number];
  selectable: boolean;
  onSelect: (source: string, index: number) => void;
}) {
  const [hint, setHint] = useState<{
    anchor: DOMRect;
    name: string;
    requirement: string;
  }>();
  const tip = useRef<HTMLDivElement>(null);
  function dismiss() {
    setHint(undefined);
  }
  useLayoutEffect(() => {
    if (!hint || !tip.current) return;
    showHint(tip.current, hint.anchor);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [hint]);
  const byId = new Map(scenes.map((s) => [s.id, s]));
  const requirements = new Map(
    things.map((t) => [t.id, t.name.trim() || "Unnamed item or fact"]),
  );
  return (
    <>
      {scenes.map((source) => {
        const seen = new Map<string, number>();
        return source.exits.map((exit, index) => {
          const target = byId.get(exit.to);
          if (!target) return null;
          const rank = seen.get(exit.to) ?? 0;
          seen.set(exit.to, rank + 1);
          const count =
            source.exits.filter((e) => e.to === target.id).length +
            target.exits.filter((e) => e.to === source.id).length;
          const lane = source === target ? rank : (count - 1) / 2 - rank;
          const path = routePath(
            points.get(source.id)!,
            points.get(target.id)!,
            lane,
          );
          const name = exit.label.trim() || "Untitled route";
          const requirement = exit.when
            ? "Requires " +
              (requirements.get(exit.when) ?? "an unknown item or fact")
            : "No requirements";
          function show(anchor: DOMRect) {
            if (selectable) setHint({ anchor, name, requirement });
          }
          const label = `Route from ${source.name || "Untitled"} to ${target.name || "Untitled"} · ${name}`;
          const select = () => {
            dismiss();
            onSelect(source.id, index);
          };
          return (
            <g
              key={index}
              className="story-route"
              role={selectable ? "button" : undefined}
              tabIndex={selectable ? 0 : undefined}
              aria-label={label}
              aria-description={requirement}
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch")
                  show(new DOMRect(e.clientX, e.clientY));
              }}
              onPointerLeave={dismiss}
              onFocus={(e) => {
                if (e.currentTarget.matches(":focus-visible"))
                  show(e.currentTarget.getBoundingClientRect());
              }}
              onBlur={dismiss}
              aria-pressed={exit === active}
              onClick={selectable ? select : undefined}
              onKeyDown={(e) => {
                if (selectable && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  select();
                }
              }}
            >
              <path
                d={path}
                fill="none"
                stroke="transparent"
                strokeWidth="22"
                strokeLinecap="round"
                pointerEvents={selectable ? "stroke" : "none"}
              />
              <path
                d={path}
                className="story-route-line"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeDasharray="7 4"
                markerEnd={
                  exit === active ? "url(#selected-tip)" : "url(#route-tip)"
                }
              />
            </g>
          );
        });
      })}
      {hint &&
        createPortal(
          <div
            ref={tip}
            className="map-action-tip story-route-tip"
            popover="auto"
            role="tooltip"
            onToggle={(e) => {
              if (e.newState === "closed") dismiss();
            }}
          >
            <strong>{hint.name}</strong>
            <div>{hint.requirement}</div>
          </div>,
          document.body,
        )}
    </>
  );
}
