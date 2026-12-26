import { useEffect, useEffectEvent, useState } from "react";
import type { AtlasView, FogIntent } from "../contracts/fog";
import { AtlasLayer } from "./atlas-layer";
export type LiveMap = {
  map: AtlasView;
  source: string;
  load: (signal: AbortSignal) => Promise<Response>;
  change?: (intent: FogIntent) => void;
};

export function useAtlasImage(atlas?: LiveMap) {
  const [retry, setRetry] = useState(0);
  const key = !atlas
    ? ""
    : [atlas.source, atlas.map.controls ? "gm" : atlas.map.version, retry].join(
        "/",
      );
  const fetchImage = useEffectEvent((signal: AbortSignal) =>
    atlas!.load(signal),
  );
  const [image, setImage] = useState<{ key: string; url?: string }>();
  useEffect(() => {
    if (!key) return;
    const abort = new AbortController();
    let url: string | undefined;
    async function load() {
      const response = await fetchImage(abort.signal);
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
  }, [key]);
  return {
    loading: image?.key !== key,
    url: image?.key === key ? image?.url : undefined,
    retry: () => setRetry((n) => n + 1),
  };
}

export function MapArtwork({
  map,
  url,
  thumbnail = false,
}: {
  map: AtlasView;
  url: string;
  thumbnail?: boolean;
}) {
  return (
    <>
      <image href={url} width={map.width} height={map.height} />
      <AtlasLayer
        map={map}
        shade={map.controls ? "gm" : undefined}
        thumbnail={thumbnail}
      />
    </>
  );
}

export function LiveAtlas({
  map,
  change,
  image,
}: LiveMap & { image: ReturnType<typeof useAtlasImage> }) {
  const [scale, setScale] = useState(1);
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
        {image.loading ? (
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
            <MapArtwork map={map} url={image.url} />
          </svg>
        ) : (
          <button onClick={image.retry}>Retry map</button>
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
