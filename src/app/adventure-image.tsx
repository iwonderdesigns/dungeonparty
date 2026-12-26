"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useState } from "react";

export const ImageSource = createContext<
  ((id: string) => Promise<Response>) | null
>(null);

// Repeated pieces share a single download while visible in the same room or draft.
type Loader = (id: string) => Promise<Response>;
type Download = {
  users: number;
  image: Promise<{ blob: Blob; url: string } | null>;
};
const downloads = new WeakMap<Loader, Map<string, Download>>();

async function download(load: Loader, asset: string) {
  const response = await load(asset);
  if (!response.ok) return null;
  const blob = await response.blob();
  return { blob, url: URL.createObjectURL(blob) };
}

function acquire(load: Loader, asset: string) {
  const entries = downloads.get(load) ?? new Map<string, Download>();
  downloads.set(load, entries);
  const entry = entries.get(asset) ?? {
    users: 0,
    image: download(load, asset).catch(() => null),
  };
  entries.set(asset, entry);
  entry.users++;
  return {
    image: entry.image,
    release() {
      if (--entry.users) return;
      // A sidebar switch or Strict Mode remount can reuse this download
      // during the same commit. Revoke only after all effects have run.
      queueMicrotask(() => {
        if (entry.users || entries.get(asset) !== entry) return;
        entries.delete(asset);
        entry.image.then((image) => {
          if (image) URL.revokeObjectURL(image.url);
        });
      });
    },
  };
}

// Uploads get independent IDs. Compare only artwork shown together, using
// the same authorized blobs as the image elements.
export function useDuplicateArtwork(assets: (string | undefined)[]) {
  const load = useContext(ImageSource);
  const ids = [...new Set(assets.filter((asset): asset is string => !!asset))];
  const key = ids.join(",");
  const [result, setResult] = useState<{
    load: Loader;
    key: string;
    duplicates: Set<string>;
  }>();
  useEffect(() => {
    if (!load || !key.includes(",")) return;
    const ids = key.split(",");
    const entries = ids.map((id) => acquire(load, id));
    let active = true;
    async function compare() {
      const images = await Promise.all(entries.map((entry) => entry.image));
      const duplicates = new Set<string>();
      const seen: Uint8Array[] = [];
      for (const [i, image] of images.entries()) {
        if (
          !active ||
          !image ||
          !images.some(
            (other) =>
              other && other !== image && other.blob.size === image.blob.size,
          )
        )
          continue;
        const bytes = new Uint8Array(await image.blob.arrayBuffer());
        if (
          seen.some(
            (previous) =>
              previous.length === bytes.length &&
              previous.every((b, j) => b === bytes[j]),
          )
        )
          duplicates.add(ids[i]);
        else seen.push(bytes);
      }
      return duplicates;
    }
    void compare()
      .catch(() => new Set<string>())
      .then((duplicates) => {
        if (active) setResult({ load, key, duplicates });
      });
    return () => {
      active = false;
      for (const entry of entries) entry.release();
    };
  }, [key, load]);
  if (!load || ids.length < 2) return;
  // Only reveal additional images once we know they are distinct.
  return result && result.load === load && result.key === key
    ? result.duplicates
    : new Set(ids.slice(1));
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
    const entry = acquire(load, asset);
    let active = true;
    entry.image.then((image) => {
      if (active) setResult({ asset, load, url: image?.url ?? null });
    });
    return () => {
      active = false;
      entry.release();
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
