"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useState } from "react";

export const ImageSource = createContext<
  ((id: string) => Promise<Response>) | null
>(null);

// Repeated pieces share a single download while visible in the same room or draft.
type Loader = (id: string) => Promise<Response>;
type Download = { users: number; url: Promise<string | null> };
const downloads = new WeakMap<Loader, Map<string, Download>>();

async function download(load: Loader, asset: string) {
  const response = await load(asset);
  if (!response.ok) return null;
  return URL.createObjectURL(await response.blob());
}

export function useAdventureImage(asset?: string) {
  const load = useContext(ImageSource);
  const [result, setResult] = useState<{
    asset: string;
    load: Loader;
    url: string | null;
  }>();
  useEffect(() => {
    if (!load || !asset) return;
    const entries = downloads.get(load) ?? new Map<string, Download>();
    downloads.set(load, entries);
    const entry = entries.get(asset) ?? {
      users: 0,
      url: download(load, asset).catch(() => null),
    };
    entries.set(asset, entry);
    entry.users++;
    let active = true;
    entry.url.then((url) => {
      if (active) setResult({ asset, load, url });
    });
    return () => {
      active = false;
      if (--entry.users === 0) {
        entries.delete(asset);
        entry.url.then((url) => {
          if (url) URL.revokeObjectURL(url);
        });
      }
    };
  }, [asset, load]);
  if (!load && asset) return null;
  return result && result.load === load && result.asset === asset
    ? result.url
    : undefined;
}

export function ArtworkSlot({
  className,
  failed = false,
}: {
  className: string;
  failed?: boolean;
}) {
  return (
    <span
      className={className + " artwork-placeholder"}
      aria-hidden={!failed || className === "item-art"}
    >
      {failed ? (className === "item-art" ? "◆" : "Image unavailable") : null}
    </span>
  );
}
export function AdventureImage({
  asset,
  alt,
  className,
}: {
  asset: string;
  alt: string;
  className: string;
}) {
  const url = useAdventureImage(asset);

  const [broken, setBroken] = useState<string>();
  return url && url !== broken ? (
    <Image
      onError={() => setBroken(url)}
      unoptimized
      src={url}
      className={className}
      width={800}
      height={600}
      alt={alt}
    />
  ) : (
    <ArtworkSlot
      className={className}
      failed={url === null || (!!url && url === broken)}
    />
  );
}
