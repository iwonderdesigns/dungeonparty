"use client";
import { useId, useRef, type ComponentProps } from "react";
import { showHint } from "./hint";

export function IconButton({
  label,
  info,
  children,
  ...props
}: ComponentProps<"button"> & { label: string; info?: string }) {
  const id = useId();
  const tip = useRef<HTMLSpanElement>(null);
  function show(e: React.SyntheticEvent<HTMLButtonElement>) {
    showHint(tip.current!, e.currentTarget.getBoundingClientRect());
  }
  function hide() {
    tip.current?.hidePopover?.();
  }
  return (
    <>
      <button
        type="button"
        className="map-action"
        aria-label={label}
        aria-describedby={id}
        onPointerEnter={show}
        onFocus={show}
        onPointerLeave={hide}
        onBlur={hide}
        onKeyDown={(e) => {
          if (e.key === "Escape" && tip.current?.matches(":popover-open")) {
            e.stopPropagation();
            hide();
          }
        }}
        {...props}
      >
        {children}
      </button>
      <span
        className="map-action-tip"
        role="tooltip"
        popover="manual"
        ref={tip}
        id={id}
      >
        {info ?? label}
      </span>
    </>
  );
}
