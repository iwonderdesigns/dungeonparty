import { useEffect, useState } from "react";
import type { AtlasView, FogIntent } from "../contracts/fog";
import { AtlasLayer } from "./atlas-layer";
export type LiveMap = {
  map: AtlasView;
  roomId: string;
  identity: () => Promise<string>;
  change?: (intent: FogIntent) => void;
};

export function LiveAtlas({ map, roomId, identity, change }: LiveMap) {
  const [scale, setScale] = useState(1);
  const [retry, setRetry] = useState(0);
  const key = roomId + "/" + (map.controls ? "gm" : map.version) + "/" + retry;
  const [image, setImage] = useState<{ key: string; url?: string }>();
  useEffect(() => {
    const abort = new AbortController();
    let url: string | undefined;
    async function load() {
      const token = await identity();
      const response = await fetch("/api/v1/rooms/" + roomId + "/atlas", {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: abort.signal,
      });
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (!abort.signal.aborted) {
        url = URL.createObjectURL(blob);
        setImage({ key, url });
      }
    }
    load().catch(() => {
      if (!abort.signal.aborted) setImage({ key });
    });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, roomId, identity]);
  return (
    <div className="live-atlas">
      <div className="flex gap-2 items-center flex-wrap">
        <button
          aria-label="Zoom out"
          disabled={scale <= 1}
          onClick={() => setScale(Math.max(1, scale / 1.5))}
        >
          −
        </button>
        <button onClick={() => setScale(1)}>Fit map</button>
        <button
          aria-label="Zoom in"
          disabled={scale >= 8}
          onClick={() => setScale(Math.min(8, scale * 1.5))}
        >
          +
        </button>
        {map.controls && <span>Dimmed areas are hidden from players.</span>}
      </div>
      <div className="live-atlas-frame">
        {image?.key !== key ? (
          <p role="status">Loading map…</p>
        ) : image.url ? (
          <svg
            role="img"
            aria-label="Story map"
            viewBox={`0 0 ${map.width} ${map.height}`}
            style={{
              width: `min(${scale * 100}%, ${(scale * 49 * map.width) / map.height}dvh)`,
              maxWidth: "none",
              margin: "auto",
            }}
          >
            <image href={image.url} width={map.width} height={map.height} />
            <AtlasLayer map={map} shade={map.controls ? "gm" : undefined} />
          </svg>
        ) : (
          <button onClick={() => setRetry(retry + 1)}>Retry map</button>
        )}
      </div>
      {map.controls?.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-2">
          <span>
            {i + 1} · {r.name}
          </span>
          {change ? (
            <button
              aria-label={(r.visible ? "Conceal " : "Reveal ") + r.name}
              onClick={() =>
                change({ type: "setRegion", region: i, visible: !r.visible })
              }
            >
              {r.visible ? "Conceal" : "Reveal"}
            </button>
          ) : (
            <span>{r.visible ? "Visible" : "Hidden"}</span>
          )}
        </div>
      ))}
      {map.controls && (
        <p>
          Overlapping areas stay visible while any covering region is revealed.
        </p>
      )}
    </div>
  );
}
