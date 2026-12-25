import { useId, type ReactNode } from "react";
import { ModalLayout } from "../modal-layout";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";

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

export function EntryCard({
  symbol,
  title,
  footer,
  children,
  onClick,
}: {
  symbol: ReactNode;
  title: string;
  footer?: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="entry-card"
      aria-haspopup="dialog"
      onClick={onClick}
    >
      <span className="entry-symbol">{symbol}</span>
      <span className="entry-summary">
        <strong>{title}</strong>
        {children}
      </span>
      <PencilSimpleIcon aria-hidden="true" size={18} />
      {footer && <span className="entry-footer">{footer}</span>}
    </button>
  );
}

export function EntryDialog({
  kind,
  heading,
  status,
  close,
  remove,
  disabled,
  children,
}: {
  kind: string;
  heading?: ReactNode;
  status: string;
  close: () => void;
  remove: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <dialog
      ref={showDialog}
      className="entry-editor"
      aria-labelledby={id}
      onKeyDown={escapeDialog(close)}
      onCancel={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <ModalLayout
        heading={
          <div className="entry-heading">
            <h2 id={id}>
              {heading}Edit {kind}
            </h2>
            <span aria-live="polite">{status}</span>
          </div>
        }
        actions={
          <>
            <button
              type="button"
              className="remove-entry"
              disabled={disabled}
              onClick={remove}
            >
              Remove {kind}
            </button>
            <button type="button" className="gold" onClick={close}>
              Done
            </button>
          </>
        }
      >
        {children}
      </ModalLayout>
    </dialog>
  );
}
