"use client";
import { showHint } from "./hint";
import { useEffect, useId, useRef, type ComponentProps } from "react";

export function RoomIcon({
  label,
  hint,
  onClick,
  children,
  ...props
}: ComponentProps<"button"> & { label: string; hint: string }) {
  const id = useId();
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);

  function show(button: HTMLButtonElement) {
    const box = tip.current;
    if (!box || !button.isConnected || button.matches(":disabled")) return;
    showHint(box, button.getBoundingClientRect());
  }
  function hide() {
    window.clearTimeout(timer.current);
    tip.current?.hidePopover();
  }
  useEffect(() => {
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, []);

  return (
    <>
      <button
        {...props}
        type="button"
        className="room-icon"
        aria-label={label}
        aria-describedby={id}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") show(e.currentTarget);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") hide();
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget);
        }}
        onBlur={hide}
        onPointerDown={(e) => {
          held.current = false;
          if (e.pointerType !== "touch") return;
          const button = e.currentTarget;
          timer.current = window.setTimeout(() => {
            held.current = true;
            show(button);
          }, 450);
        }}
        onPointerUp={() => window.clearTimeout(timer.current)}
        onPointerCancel={hide}
        onClick={(e) => {
          if (held.current && e.detail !== 0) {
            held.current = false;
            return;
          }
          hide();
          onClick?.(e);
        }}
      >
        {children}
      </button>
      <div
        popover="auto"
        ref={tip}
        id={id}
        role="tooltip"
        className="room-hint"
      >
        <strong>{label}</strong>
        {hint}
      </div>
    </>
  );
}
