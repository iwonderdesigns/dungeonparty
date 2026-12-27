import { useState } from "react";
import type { Draft, SceneDraft } from "../../contracts/adventure";
import type { View } from "../../contracts/game";
import { DetailDialog, useDetailDialog } from "../detail-dialog";
import {
  Inventory,
  Trail,
  useDiscoveries,
  useInspections,
} from "../field-guide";
import { MoveSummary } from "../move-summary";
import { RollDialogs } from "../roll-dialog";
import { RichText } from "../rich-text";
import { SceneMap } from "../scene-map";
import { usePendingAction } from "../pending-button";
import type { Intent } from "../table";
import type { Api } from "./workshop";

type Snapshot = Pick<
  View,
  | "sceneMap"
  | "actions"
  | "terminal"
  | "sceneVisit"
  | "observedSeq"
  | "pack"
  | "itemImages"
  | "itemDescriptions"
> & {
  combat: boolean;
  result?: string;
  discoveries?: View["history"];
  rollEntry?: View["history"][number];
};

function PreviewDiscoveries({ snapshot }: { snapshot: Snapshot }) {
  const dialog = useDetailDialog("Discoveries");
  const history = snapshot.discoveries ?? [];
  const inspections = useInspections(snapshot);
  const { button, notice } = useDiscoveries(
    { history, observedSeq: snapshot.observedSeq },
    inspections,
    dialog.visible,
    dialog.showFrom,
  );
  return (
    <>
      {button}
      {notice}
      {dialog.visible && (
        <DetailDialog dialog={dialog}>
          <Trail view={{ history, earlierOmitted: false }} discoveries />
        </DetailDialog>
      )}
    </>
  );
}

export function PlayerMapPreview({
  api,
  id,
  draft,
  scene,
}: {
  api: Api;
  id: string;
  draft: Draft;
  scene: SceneDraft;
}) {
  const dialog = useDetailDialog("Player preview");
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [found, setFound] = useState<string[]>([]);
  const carried = snapshot?.pack.filter((item) => !found.includes(item)) ?? [];
  const [error, setError] = useState("");
  const [tab, setTab] = useState("");
  const pending = usePendingAction();
  function act(intent: Intent) {
    if (!snapshot) return;
    setError("");
    pending.run(
      "move",
      async () => {
        const next = await api<Snapshot>({
          op: "mapPreview",
          id,
          tab,
          body: {
            ...intent,
            commandId: crypto.randomUUID(),
            observedSeq: snapshot.observedSeq,
            sceneVisit: snapshot.sceneVisit,
          },
        });
        setFound(next.pack.filter((item) => !snapshot.pack.includes(item)));
        setSnapshot(next);
      },
      setError,
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={pending.busy}
        onClick={(event) => {
          const session = crypto.randomUUID();
          setTab(session);
          setSnapshot(undefined);
          setFound([]);
          setError("");
          dialog.show(event);
          pending.run(
            "start",
            async () => {
              setSnapshot(
                await api<Snapshot>({
                  op: "mapPreview",
                  id,
                  tab: session,
                  draft: {
                    ...draft,
                    entry: scene.id,
                    scenes: [{ ...scene, exits: [] }],
                    regions: undefined,
                    customObjects: undefined,
                  },
                }),
              );
            },
            setError,
          );
        }}
      >
        Preview as player
      </button>
      <div className="guide map-preview">
        <DetailDialog dialog={dialog} subtitle={scene.name}>
          {snapshot && (
            <RollDialogs
              observedSeq={snapshot.observedSeq}
              history={snapshot.rollEntry ? [snapshot.rollEntry] : []}
            />
          )}
          {snapshot?.sceneMap ? (
            <SceneMap
              player
              autoConfirm
              map={snapshot.sceneMap}
              act={snapshot.terminal ? undefined : act}
              feedbackKey={found.length ? snapshot.observedSeq : undefined}
              feedback={
                <>
                  <div role="status">
                    {pending.busy ? (
                      "Updating…"
                    ) : (
                      <RichText>{snapshot.result}</RichText>
                    )}
                  </div>
                  {found.length > 0 && (
                    <Inventory
                      found
                      pack={found}
                      itemImages={snapshot.itemImages}
                      itemDescriptions={snapshot.itemDescriptions}
                    />
                  )}
                  {snapshot.combat && (
                    <p>Combat started. Use Rehearse to play the encounter.</p>
                  )}
                  {error && <p role="alert">{error}</p>}
                </>
              }
            >
              <PreviewDiscoveries snapshot={snapshot} />
              {snapshot.actions.length > 0 && (
                <div className="preview-actions">
                  <h3>Scene actions</h3>
                  {snapshot.actions.map((a) => (
                    <button
                      className="choice"
                      key={a.id}
                      disabled={pending.busy}
                      onClick={() => act({ type: "propose", action: a.id })}
                    >
                      <MoveSummary
                        label={a.label}
                        glyph={a.glyph}
                        image={a.beforeImage}
                        check={a.check}
                      >
                        {a.hint && <span>{a.hint}</span>}
                      </MoveSummary>
                    </button>
                  ))}
                </div>
              )}
              {carried.length > 0 && (
                <Inventory
                  pack={carried}
                  itemImages={snapshot.itemImages}
                  itemDescriptions={snapshot.itemDescriptions}
                />
              )}
              <small>
                Preview actions are confirmed automatically. Close to discard
                changes.
              </small>
            </SceneMap>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : (
            <p role="status">Loading map…</p>
          )}
        </DetailDialog>
      </div>
    </>
  );
}
