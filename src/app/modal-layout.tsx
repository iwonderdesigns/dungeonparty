import type { ReactNode } from "react";

// Keep the dialog and optional form in charge of native focus and submission.
export function ModalLayout({
  heading,
  children,
  actions,
}: {
  heading: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="modal-layout">
      <div className="modal-heading">{heading}</div>
      <div className="modal-body">{children}</div>
      {actions && <div className="modal-actions">{actions}</div>}
    </div>
  );
}
