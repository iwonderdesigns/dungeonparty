"use client";
import { useId, useRef, type ReactNode } from "react";
import { ModalLayout } from "./modal-layout";

export function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  // On a deep link React attaches nested refs before their parents.
  const parents: HTMLDialogElement[] = [];
  for (
    let parent = dialog.parentElement?.closest("dialog");
    parent && !parent.open;
    parent = parent.parentElement?.closest("dialog")
  )
    parents.unshift(parent);
  for (const parent of parents) parent.showModal();
  if (!dialog.open) dialog.showModal();
  return () => dialog.close();
}

// Browsers can group dialogs opened without separate user gestures.
// Handle Escape on the focused layer before native dismissal closes the group.
export function escapeDialog(close: () => void) {
  return (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      event.target instanceof Element &&
      event.target.closest(":modal") === event.currentTarget
    ) {
      event.preventDefault();
      close();
    }
  };
}

// Ask before discarding work. Focus starts on the safe choice.
export function ConfirmDialog({
  title,
  confirm,
  cancel = "Cancel",
  danger = false,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const safe = useRef<HTMLButtonElement>(null);
  return (
    <dialog
      ref={(dialog) => {
        const close = showDialog(dialog);
        safe.current?.focus();
        return close;
      }}
      className="confirm-dialog"
      role="alertdialog"
      aria-labelledby={id}
      aria-describedby={id + "-text"}
      onKeyDown={escapeDialog(onCancel)}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onCancel();
      }}
    >
      <ModalLayout
        heading={<h2 id={id}>{title}</h2>}
        actions={
          <>
            <button type="button" ref={safe} onClick={onCancel}>
              {cancel}
            </button>
            <button
              type="button"
              className={danger ? "danger" : "primary"}
              onClick={() => {
                // Return focus to the layer below before the action removes it.
                safe.current?.closest("dialog")?.close();
                onConfirm();
              }}
            >
              {confirm}
            </button>
          </>
        }
      >
        <p id={id + "-text"}>{children}</p>
      </ModalLayout>
    </dialog>
  );
}
