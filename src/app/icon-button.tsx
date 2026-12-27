"use client";
import { showHint } from "./hint";
import {
  useState,
  useEffectEvent,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
} from "react";

export function useHintDismiss(open: boolean, hide: () => void) {
  const dismiss = useEffectEvent(hide);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);
}
export function IconButton({
  label,
  hint,
  info,
  className,
  onKeyDown,
  onPointerDown,
  type = "button",
  onClick,
  children,
  ...props
}: ComponentProps<"button"> & { label: string; hint?: string; info?: string }) {
  const id = useId();
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const [open, setOpen] = useState(false);

  function show(button: HTMLButtonElement) {
    const box = tip.current;
    if (!box || !button.isConnected || button.matches(":disabled")) return;
    showHint(box, button.getBoundingClientRect());
  }
  function hide() {
    window.clearTimeout(timer.current);
    tip.current?.hidePopover?.();
  }
  useHintDismiss(open, hide);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <>
      <button
        {...props}
        type={type}
        className={className ?? (hint ? "room-icon" : "map-action")}
        onKeyDown={(e) => {
          if (e.key === "Escape" && tip.current?.matches(":popover-open")) {
            e.stopPropagation();
            e.preventDefault();
            hide();
            return;
          }
          onKeyDown?.(e);
        }}
        aria-label={label}
        aria-describedby={hint || (info && info !== label) ? id : undefined}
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
          onPointerDown?.(e);
          if (e.defaultPrevented) return hide();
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
            e.preventDefault();
            return;
          }
          hide();
          onClick?.(e);
        }}
      >
        {children}
      </button>
      <div
        popover={hint ? "auto" : "manual"}
        onToggle={(e) => setOpen(e.newState === "open")}
        ref={tip}
        id={id}
        role="tooltip"
        className={hint ? "tooltip with-heading" : "tooltip"}
      >
        {hint ? (
          <>
            <strong>{label}</strong>
            {hint}
          </>
        ) : (
          (info ?? label)
        )}
      </div>
    </>
  );
}
