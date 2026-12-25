"use client";

import { ModalLayout } from "./modal-layout";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

export function useDetailDialog(title: string) {
  const [visible, setVisible] = useState(false);

  function show(event: MouseEvent<HTMLButtonElement>) {
    // Native dialogs restore focus to the active element, including on Escape.
    event.currentTarget.focus({ preventScroll: true });
    setVisible(true);
  }

  return { title, visible, show, onClose: () => setVisible(false) };
}

export function DetailDialog({
  dialog,
  subtitle,
  children,
}: {
  dialog: ReturnType<typeof useDetailDialog>;
  subtitle?: string;
  children: ReactNode;
}) {
  const heading = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (dialog.visible) ref.current?.showModal();
  }, [dialog.visible]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onClose={dialog.onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <ModalLayout
        heading={
          <div className="guide-heading">
            <div>
              {subtitle && <small className="eyebrow">{subtitle}</small>}
              <h2 id={heading}>{dialog.title}</h2>
            </div>
            <button type="button" onClick={() => ref.current?.close()}>
              Close
            </button>
          </div>
        }
      >
        {dialog.visible && <div className="guide-page">{children}</div>}
      </ModalLayout>
    </dialog>
  );
}
