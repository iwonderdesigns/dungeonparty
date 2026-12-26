import { MinusIcon } from "@phosphor-icons/react/dist/csr/Minus";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { IconButton } from "./icon-button";

// Every map zooms in the same steps. Limits depend on the size of the map.
export function ZoomControl({
  zoom,
  min,
  max,
  onZoom,
  onFit,
}: {
  zoom: number;
  min: number;
  max: number;
  onZoom: (zoom: number) => void;
  onFit: () => void;
}) {
  const percent = Math.round(zoom * 100) + "%";
  return (
    <>
      <IconButton
        label="Zoom out"
        disabled={zoom <= min}
        onClick={() => onZoom(Math.max(min, zoom / 1.25))}
      >
        <MinusIcon />
      </IconButton>
      <IconButton
        label="Fit map"
        info={"Fit map · Now " + percent}
        onClick={onFit}
      >
        <span className="zoom-level">{percent}</span>
      </IconButton>
      <IconButton
        label="Zoom in"
        disabled={zoom >= max}
        onClick={() => onZoom(Math.min(max, zoom * 1.25))}
      >
        <PlusIcon />
      </IconButton>
    </>
  );
}
