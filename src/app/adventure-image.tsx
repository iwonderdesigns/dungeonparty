"use client";

import Image from "next/image";
import { createContext, useContext, useEffect, useState } from "react";

export const ImageSource = createContext<
  ((id: string) => Promise<Response>) | null
>(null);

export function AdventureImage({
  asset,
  alt,
  className,
}: {
  asset: string;
  alt: string;
  className: string;
}) {
  const load = useContext(ImageSource);
  const [result, setResult] = useState<{ asset: string; url?: string }>();
  useEffect(() => {
    if (!load) return;
    let active = true;
    let url: string | undefined;
    async function fetchImage(request: NonNullable<typeof load>) {
      const response = await request(asset);
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (!active) return;
      url = URL.createObjectURL(blob);
      setResult({ asset, url });
    }
    fetchImage(load).catch(() => {
      if (active) setResult({ asset });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset, load]);
  if (!load || result?.asset !== asset) return null;
  return result.url ? (
    <Image
      unoptimized
      src={result.url}
      className={className}
      width={800}
      height={600}
      alt={alt}
    />
  ) : (
    <span className="text-sm">Image unavailable</span>
  );
}
