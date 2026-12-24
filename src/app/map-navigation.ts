import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Anchor = { x: number; y: number; left: number; top: number };

export function wheelZoom(
  zoom: number,
  deltaY: number,
  mode: number,
  min = 0.5,
  max = 12,
) {
  const pixels = deltaY * (mode === 1 ? 16 : mode === 2 ? 100 : 1);
  const steps = Math.max(-1, Math.min(1, -pixels / 100));
  return Math.min(max, Math.max(min, zoom * 1.25 ** steps));
}

// Keep the same map point under the cursor across changes in SVG size.
export function useMapNavigation(min = 0.5, max = 12) {
  const scroll = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [space, setSpace] = useState(false);
  const anchor = useRef<Anchor | null>(null);

  useEffect(() => {
    const box = scroll.current!;
    const grid = box.querySelector("svg")!;
    function wheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (!e.deltaY || e.buttons) return;
      const rect = grid.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      anchor.current = {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
        left: e.clientX,
        top: e.clientY,
      };
      const { deltaY, deltaMode } = e;
      setZoom((current) => wheelZoom(current, deltaY, deltaMode, min, max));
    }
    function down(e: KeyboardEvent) {
      if (
        e.key !== " " ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.defaultPrevented
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable]")
      )
        return;
      if (document.activeElement !== grid && !box.matches(":hover")) return;
      e.preventDefault();
      setSpace(true);
    }
    function release() {
      setSpace(false);
    }
    function up(e: KeyboardEvent) {
      if (e.key === " ") release();
    }
    // React wheel handlers are passive. Only intercept modified wheels on the map.
    box.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    return () => {
      box.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
    };
  }, [min, max]);

  useLayoutEffect(() => {
    const pt = anchor.current;
    if (!pt) return;
    anchor.current = null;
    const box = scroll.current!;
    const rect = box.querySelector("svg")!.getBoundingClientRect();
    box.scrollLeft += rect.left + rect.width * pt.x - pt.left;
    box.scrollTop += rect.top + rect.height * pt.y - pt.top;
  }, [zoom]);

  function changeZoom(next: number, center = false) {
    anchor.current = null;
    const box = scroll.current;
    if (center && box) {
      const rect = box.querySelector("svg")!.getBoundingClientRect();
      const frame = box.getBoundingClientRect();
      const left = frame.left + frame.width / 2,
        top = frame.top + frame.height / 2;
      anchor.current = {
        left,
        top,
        x: (left - rect.left) / rect.width,
        y: (top - rect.top) / rect.height,
      };
    }
    setZoom(Math.max(min, Math.min(max, next)));
  }
  return { scroll, zoom, setZoom: changeZoom, space };
}
