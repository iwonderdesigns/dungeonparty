import { ModalLayout } from "../modal-layout";
import { useState, type ReactNode } from "react";
import { ActionGlyph } from "../action-glyph";
import { blankAction } from "../../contracts/adventure";
import type { Glyph } from "../../contracts/maps";
import type { Interaction } from "../../contracts/action";
import { Dropdown } from "./dropdown";

type Kind = "inspect" | "collect";
function show(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

export function MapInteractions({
  piece,
  commit,
  status,
  feedback,
  uploading,
  fields,
}: {
  piece: Glyph;
  commit: (kind: Kind, value?: Interaction) => void;
  status: string;
  feedback: ReactNode;
  uploading: boolean;
  fields: (action: Interaction, kind: Kind) => ReactNode;
}) {
  const [editing, edit] = useState<Kind>();
  const action = editing && piece[editing];
  const close = () => edit(undefined);
  function card(kind: Kind, title: string) {
    const entry = piece[kind];
    return (
      <button
        type="button"
        className="entry-card"
        onClick={() => {
          if (!entry) {
            commit(kind, {
              ...blankAction(),
              label:
                (kind === "inspect" ? "Inspect " : "Collect ") + piece.name,
            });
          }
          edit(kind);
        }}
      >
        <span className="entry-symbol">
          <ActionGlyph glyph={kind === "inspect" ? "search" : "collect"} />
        </span>
        <span className="entry-summary">
          <strong>{entry ? title : "Add " + title.toLowerCase()}</strong>
          {entry ? (
            <>
              <span>{entry.label}</span>
              <span className="entry-roll">
                {kind === "collect" && piece.link?.mode !== "collect"
                  ? "Inactive · Enable Collectible"
                  : entry.ability
                    ? entry.skill + " · DC " + entry.dc
                    : "No ability check"}
              </span>
            </>
          ) : (
            <span>
              {kind === "inspect"
                ? "Reveal hidden details"
                : "Add a check or trap"}
            </span>
          )}
        </span>
      </button>
    );
  }
  return (
    <div className="object-actions">
      {card("inspect", "Inspection")}
      {(piece.link?.mode === "collect" || piece.collect) &&
        card("collect", "Collection action")}
      {editing && action && (
        <dialog
          ref={show}
          className="entry-editor"
          aria-label={
            editing === "inspect" ? "Edit inspection" : "Edit collection"
          }
          onCancel={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <ModalLayout
            heading={
              <div className="entry-heading">
                <h2>{editing === "inspect" ? "Inspection" : "Collection"}</h2>
                <span aria-live="polite">{status}</span>
              </div>
            }
            actions={
              <>
                <button
                  disabled={
                    uploading ||
                    (editing === "inspect" && !!piece.collect?.inspection)
                  }
                  className="remove-entry"
                  onClick={() => {
                    if (editing === "inspect" && piece.collect?.inspection) {
                      // Removing a prerequisite must never silently unlock a pickup.
                      return;
                    }
                    commit(editing);
                    close();
                  }}
                >
                  Remove{" "}
                  {editing === "inspect" ? "inspection" : "collection action"}
                </button>
                <button className="gold" onClick={close}>
                  Done
                </button>
              </>
            }
          >
            {feedback}
            <p className="object-context">
              {piece.name} ·{" "}
              {editing === "inspect"
                ? "Success reveals these details to the party. The object stays on the map."
                : "Success adds the linked item to party inventory and removes the object."}
            </p>
            {editing === "collect" && (piece.inspect || action.inspection) && (
              <label>
                After inspection
                <Dropdown
                  value={action.inspection ?? ""}
                  onChange={(e) => {
                    const mode = e.target.value;
                    commit(editing, {
                      ...action,
                      inspection:
                        mode === "advantage" || mode === "required"
                          ? mode
                          : undefined,
                    });
                  }}
                >
                  <option value="">No change</option>
                  <option value="required">
                    Require successful inspection
                  </option>
                  <option value="advantage" disabled={!action.ability}>
                    Advantage after successful inspection
                  </option>
                </Dropdown>
              </label>
            )}
            {fields(action, editing)}
            {action.ability && (
              <>
                {editing === "collect" && (
                  <label className="effect-toggle">
                    <input
                      type="checkbox"
                      checked={!!action.collectOnFailure}
                      onChange={(e) => {
                        commit(editing, {
                          ...action,
                          collectOnFailure: e.target.checked,
                        });
                      }}
                    />
                    Collect the item even on failure
                  </label>
                )}
                {!(editing === "collect" && action.collectOnFailure) && (
                  <label className="effect-toggle">
                    <input
                      type="checkbox"
                      checked={!!action.retry}
                      onChange={(e) => {
                        commit(editing, { ...action, retry: e.target.checked });
                      }}
                    />
                    Allow retries after failure
                  </label>
                )}
              </>
            )}
            {editing === "inspect" && piece.collect?.inspection && (
              <p>
                Clear the inspection requirement in Collection before removing
                this inspection.
              </p>
            )}
          </ModalLayout>
        </dialog>
      )}
    </div>
  );
}
