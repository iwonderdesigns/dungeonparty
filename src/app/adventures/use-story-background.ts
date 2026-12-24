import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { imageSize } from "../../engine/fog";
import { maxMapBytes } from "../../contracts/adventure";

export type BackgroundRequest = (source: File | string) => Promise<Response>;
type Art = { id: string; url: string; width: number; height: number };

export function useStoryBackground(
  id: string | undefined,
  request: BackgroundRequest,
  change: (id?: string) => void,
) {
  const [art, setArt] = useState<Art>();
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  // An upload may finish after a pin move or a text edit. Apply it to the latest draft.
  const latest = useRef(change);
  useLayoutEffect(() => {
    latest.current = change;
  });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let url: string | undefined;
    async function load(key: string) {
      const blob = await (await request(key)).blob();
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      const image = new Image();
      image.src = url;
      await image.decode();
      if (cancelled) return;
      setArt({ id: key, url, ...imageSize(image.width, image.height) });
    }
    load(id).catch(() => {
      if (!cancelled)
        setError(
          "Could not load the map background. Retry by reopening Story Map or replace the image.",
        );
    });
    return () => {
      cancelled = true;
      // Undo can request this ID again after its object URL has been revoked.
      if (url) {
        URL.revokeObjectURL(url);
        setArt(undefined);
      }
    };
  }, [id, request]);
  async function upload(file: File) {
    if (file.size > maxMapBytes || !file.size)
      return setError("Choose a PNG, JPEG or WebP file up to 4 MB.");
    setError("");
    setUploading(true);
    try {
      const result = await (await request(file)).json();
      if (mounted.current) latest.current(result.id);
    } catch (e) {
      if (mounted.current)
        setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      if (mounted.current) setUploading(false);
    }
  }
  return {
    art: art?.id === id ? art : undefined,
    upload,
    uploading,
    error,
    reset: () => {
      setError("");
      change();
    },
  };
}
