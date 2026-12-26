import { useId, useRef } from "react";
import { DotsThreeIcon } from "@phosphor-icons/react/dist/csr/DotsThree";

/** A short list of secondary buttons. Choosing one closes it. */
export function MoreMenu({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="more-trigger"
        aria-label={label}
        disabled={disabled}
        popoverTarget={id}
      >
        <DotsThreeIcon aria-hidden="true" weight="bold" size={22} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="more-menu"
        onClick={() => menu.current?.hidePopover()}
        onToggle={(event) => {
          const box = event.currentTarget;
          const anchor = trigger.current?.getBoundingClientRect();
          if (event.newState !== "open" || !anchor) return;
          const below = anchor.bottom + 6;
          box.style.top =
            (below + box.offsetHeight > window.innerHeight - 8
              ? Math.max(8, anchor.top - box.offsetHeight - 6)
              : below) + "px";
          box.style.left =
            Math.max(
              8,
              Math.min(anchor.left, window.innerWidth - box.offsetWidth - 8),
            ) + "px";
        }}
      >
        {children}
      </div>
    </>
  );
}
