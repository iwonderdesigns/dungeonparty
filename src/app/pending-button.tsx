import { useRef, useState, useTransition, type ComponentProps } from "react";

// Acquire the lock before starting work, including clicks in the same render.
export function usePendingAction() {
  const lock = useRef(false);
  const [active, setActive] = useState<string>();
  const [navigating, start] = useTransition();
  function run(
    key: string,
    task: () => Promise<unknown>,
    fail: (message: string) => void,
  ) {
    if (lock.current || navigating) return;
    lock.current = true;
    setActive(key);
    start(async () => {
      try {
        await task();
      } catch (e) {
        fail(e instanceof Error ? e.message : "Try again.");
      } finally {
        lock.current = false;
        setActive(undefined);
      }
    });
  }
  return { run, active, busy: !!active || navigating };
}

export function PendingButton({
  pending,
  children,
  disabled,
  ...props
}: ComponentProps<"button"> & { pending?: string }) {
  return (
    <button {...props} disabled={disabled || !!pending} aria-busy={!!pending}>
      {children}
      {pending && <span role="status"> · {pending}</span>}
    </button>
  );
}
