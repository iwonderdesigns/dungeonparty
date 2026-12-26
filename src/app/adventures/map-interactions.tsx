import { EntryCard, EntryDialog } from "./entry";
import { type ReactNode } from "react";
import { ActionGlyph } from "../action-glyph";
import { blankAction } from "../../contracts/adventure";
import type { Glyph } from "../../contracts/maps";
import type { Interaction } from "../../contracts/action";
import { Dropdown } from "../dropdown";

type Kind = "inspect" | "collect";
export function MapInteractions({
  piece,
  direct,
  open,
  commit,
  status,
  feedback,
  uploading,
  fields,
  images,
}: {
  piece: Glyph;
  open?: (kind: Kind) => void;
  direct?: { kind: Kind; close: () => void };
  commit: (kind: Kind, value?: Interaction) => void;
  status: string;
  feedback: ReactNode;
  uploading: boolean;
  fields: (action: Interaction, kind: Kind) => ReactNode;
  images: (action: Interaction, kind: Kind) => ReactNode;
}) {
  const editing = direct?.kind;
  const action = editing && piece[editing];

  function card(kind: Kind, title: string) {
    const entry = piece[kind];
    return (
      <EntryCard
        symbol={
          <ActionGlyph glyph={kind === "inspect" ? "search" : "collect"} />
        }
        title={entry ? title : "Add " + title.toLowerCase()}
        onClick={() => {
          if (!entry) {
            commit(kind, {
              ...blankAction(),
              label:
                (kind === "inspect" ? "Inspect " : "Collect ") + piece.name,
            });
          }
          open?.(kind);
        }}
      >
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
      </EntryCard>
    );
  }
  return (
    <div className="object-actions">
      {!direct && card("inspect", "Inspection")}
      {!direct &&
        (piece.link?.mode === "collect" || piece.collect) &&
        card("collect", "Collection action")}
      {editing && action && (
        <EntryDialog
          kind={editing === "inspect" ? "inspection" : "collection action"}
          status={status}
          close={direct.close}
          disabled={
            uploading || (editing === "inspect" && !!piece.collect?.inspection)
          }
          remove={() => {
            if (editing === "inspect" && piece.collect?.inspection) return;
            commit(editing);
            direct.close();
          }}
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
                <option value="required">Require successful inspection</option>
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
          {images(action, editing)}
          {editing === "inspect" && piece.collect?.inspection && (
            <p>
              Clear the inspection requirement in Collection before removing
              this inspection.
            </p>
          )}
        </EntryDialog>
      )}
    </div>
  );
}
