import { ArrowUUpLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowUUpLeft";
import { ArrowUUpRightIcon } from "@phosphor-icons/react/dist/csr/ArrowUUpRight";
import { IconButton } from "../icon-button";

export type EditHistory = {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

// Keep an exhausted button focusable so keyboard focus is not lost.
export function HistoryButtons({ history }: { history: EditHistory }) {
  return (
    <div role="group" aria-label="Edit history" className="edit-history">
      <IconButton
        label="Undo"
        aria-disabled={!history.canUndo}
        onClick={history.undo}
      >
        <ArrowUUpLeftIcon />
      </IconButton>
      <IconButton
        label="Redo"
        aria-disabled={!history.canRedo}
        onClick={history.redo}
      >
        <ArrowUUpRightIcon />
      </IconButton>
    </div>
  );
}
