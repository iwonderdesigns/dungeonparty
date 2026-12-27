import { useCallback, useId } from "react";
import type { Finding, FixTarget } from "../../contracts/readiness";
import { CloseButton, escapeDialog, showDialog } from "../dialog";
import { ModalLayout } from "../modal-layout";
import type { EditorView } from "./editor-location";

export type Report = {
  issues?: Finding[];
  problem?: string;
  preview?: boolean;
};

export function checkProblem(error: unknown, preview = false): Report {
  const failure = error as { issues?: Finding[]; message?: string };
  if (failure?.issues?.length) return { issues: failure.issues };
  return { preview, problem: failure?.message || "Try again." };
}

function destination(target: FixTarget): [string, EditorView] {
  const tab = "Story Map";
  switch (target.kind) {
    case "overview":
      return ["Open overview", { tab: "Overview" }];
    case "map":
      return ["Open Story Map", { tab }];
    case "things":
      return ["Open Items & Facts", { tab: "Items & Facts" }];
    case "thing":
      return [
        target.item ? "Edit item" : "Edit fact",
        { tab: "Items & Facts", thing: { id: target.id, item: target.item } },
      ];
    case "object":
      return [
        "Edit object",
        { tab, scene: { id: target.id, map: true, piece: target.piece } },
      ];
    case "scene":
      return ["Edit scene", { tab, scene: { id: target.id } }];
    case "route":
    case "action":
      return [
        target.kind === "route" ? "Edit route" : "Edit action",
        {
          tab,
          scene: { id: target.id },
          detail: {
            sceneId: target.id,
            target: { kind: target.kind, index: target.index },
          },
        },
      ];
  }
}

export function Readiness({
  report,
  trigger,
  close,
  open,
}: {
  report: Report;
  trigger: HTMLButtonElement;
  close: () => void;
  open: (view: EditorView) => void;
}) {
  const id = useId();
  const show = useCallback(
    (dialog: HTMLDialogElement | null) => {
      // The pending request disabled the button and dropped browser focus.
      if (dialog) trigger.focus({ preventScroll: true });
      return showDialog(dialog);
    },
    [trigger],
  );
  const { issues, problem, preview } = report;
  const title = problem
    ? preview
      ? "Cannot rehearse"
      : "Could not check readiness"
    : issues
      ? "Not ready to host"
      : "Ready to host";
  return (
    <dialog
      ref={show}
      className="readiness"
      aria-labelledby={id}
      onKeyDown={escapeDialog(close)}
      onCancel={close}
    >
      <ModalLayout
        heading={
          <div className="story-help-heading">
            <h2 id={id} tabIndex={-1} data-first-focus>
              {title}
            </h2>
            <CloseButton onClick={close} />
          </div>
        }
      >
        {issues ? (
          <>
            <p>
              {issues.length === 1
                ? "Fix this issue"
                : "Fix these " + issues.length + " issues"}{" "}
              and check again.
            </p>
            <ol>
              {issues.map(({ location, message, target }, i) => {
                const [label, view] = destination(target);
                const description = id + "-" + i;
                return (
                  <li key={i}>
                    <div id={description}>
                      <strong>{location}</strong>
                      <p>{message}</p>
                    </div>
                    <button
                      aria-describedby={description}
                      onClick={() => {
                        close();
                        open(view);
                      }}
                    >
                      {label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <p>
            {problem ||
              "The adventure passed the structural checks. Rehearse each route to test its conditions before hosting."}
          </p>
        )}
      </ModalLayout>
    </dialog>
  );
}
