"use client";

import { CloseButton } from "./dialog";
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

  function showFrom(trigger: HTMLButtonElement | null) {
    // Native dialogs restore focus to the active element, including on Escape.
    trigger?.focus({ preventScroll: true });
    setVisible(true);
  }

  function show(event: MouseEvent<HTMLButtonElement>) {
    showFrom(event.currentTarget);
  }

  return { title, visible, show, showFrom, onClose: () => setVisible(false) };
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
      onClose={(event) => {
        // React also delivers close events from nested dialogs and portals.
        if (event.target === event.currentTarget) dialog.onClose();
      }}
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
            <CloseButton onClick={() => ref.current?.close()} />
          </div>
        }
      >
        {dialog.visible && <div className="guide-page">{children}</div>}
      </ModalLayout>
    </dialog>
  );
}
