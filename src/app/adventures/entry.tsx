import { useId, type ReactNode } from "react";
import { escapeDialog, showDialog } from "../dialog";
import { ModalLayout } from "../modal-layout";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/csr/PencilSimple";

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

/** The same footer for an entry, in a dialog or beside a map. */
export function EntryActions({
  kind,
  disabled,
  remove,
  close,
}: {
  kind: string;
  disabled?: boolean;
  remove: () => void;
  close: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className="danger"
        disabled={disabled}
        onClick={remove}
      >
        Remove {kind}
      </button>
      <button type="button" className="primary" onClick={close}>
        Done
      </button>
    </>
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
          <EntryActions
            kind={kind}
            disabled={disabled}
            remove={remove}
            close={close}
          />
        }
      >
        {children}
      </ModalLayout>
    </dialog>
  );
}
