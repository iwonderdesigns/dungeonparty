"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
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
  // React focuses autoFocus fields before the dialog opens, so mark the field instead.
  const first = dialog.querySelector<HTMLElement>("[data-first-focus]");
  // Without a ready control the browser focuses the scrolling body, which clips
  // its outline. Name the dialog instead.
  const heading =
    document.activeElement?.matches("dialog, .modal-body") &&
    dialog.querySelector<HTMLElement>(".modal-heading :is(h1, h2)");
  if (heading) heading.tabIndex = -1;
  (first ?? (heading || undefined))?.focus();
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

// Dismiss a read-only view. Forms use Cancel and Save, autosaving editors use Done.
export function CloseButton({
  label = "Close",
  onClick,
}: {
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="close-button"
      aria-label={label}
      onClick={onClick}
    >
      <XIcon aria-hidden="true" size={20} />
    </button>
  );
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
      onKeyDown={(event) => {
        // Keep shortcuts on the page or map below from acting.
        event.stopPropagation();
        escapeDialog(onCancel)(event);
      }}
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

type Question = Omit<
  Parameters<typeof ConfirmDialog>[0],
  "onCancel" | "children"
> & { text: ReactNode };

// Render `confirmation` once, outside any fieldset the action disables.
export function useConfirm() {
  const [question, ask] = useState<Question>();
  const done = () => ask(undefined);
  const { text, onConfirm, ...props } = question ?? {};
  const confirmation = question && (
    <ConfirmDialog
      {...(props as Question)}
      onCancel={done}
      onConfirm={() => {
        done();
        onConfirm?.();
      }}
    >
      {text}
    </ConfirmDialog>
  );
  return { ask, confirmation };
}
