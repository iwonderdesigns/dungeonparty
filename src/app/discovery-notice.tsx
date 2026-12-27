"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { JournalEntry } from "../contracts/game";
import { CloseButton } from "./dialog";

type Inspection = NonNullable<JournalEntry["inspection"]>;

export function DiscoveryNotice({
  inspection,
  open,
  dismiss,
}: {
  inspection: Inspection;
  open: () => void;
  dismiss: () => void;
}) {
  const notice = useRef<HTMLDivElement>(null);
  const expire = useEffectEvent(dismiss);
  const [visible, show] = useState(false);
  useEffect(() => {
    const element = notice.current;
    if (!element) return;
    // Let the roll dialog finish first. Time spent in another dialog or
    // background tab should not cost the player their chance to read this.
    let remaining = 8000;
    const timer = window.setInterval(() => {
      const blocked =
        document.hidden ||
        Array.from(document.querySelectorAll("dialog:modal")).some(
          (dialog) => !dialog.contains(element),
        );
      show(!blocked);
      if (blocked || element.matches(":hover, :focus-within")) return;
      remaining -= 250;
      if (remaining <= 0) expire();
    }, 250);
    return () => clearInterval(timer);
  }, []);
  return (
    <div
      className="discovery-notice"
      ref={notice}
      data-passed={inspection.passed}
      hidden={!visible}
    >
      <button type="button" aria-haspopup="dialog" onClick={open}>
        <span aria-live="polite" aria-atomic="true">
          {visible && (
            <>
              <strong>
                {inspection.passed
                  ? "New discovery"
                  : inspection.followUp
                    ? "Follow-up failed"
                    : "Inspection failed"}
              </strong>
              <span>{inspection.object}</span>
            </>
          )}
        </span>
        <small>View discoveries →</small>
      </button>
      <CloseButton label="Dismiss notification" onClick={dismiss} />
    </div>
  );
}
