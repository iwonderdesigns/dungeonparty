import type { SupabaseClient } from "@supabase/supabase-js";
import { createRequire } from "node:module";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./rooms";
import { reply } from "./player-api";
import { maxMapBytes } from "../contracts/adventure";

async function normalizeImage(bytes: Uint8Array, width = 2480, height = 4840) {
  // Load the native binding directly under Bun, outside the Next dev bundle.
  const sharp = createRequire(process.cwd() + "/package.json")(
    "sharp",
  ) as typeof import("sharp").default;
  const image = sharp(bytes, { limitInputPixels: 32000000, failOn: "warning" });
  const metadata = await image.metadata();
  if (
    !["png", "jpeg", "webp"].includes(metadata.format) ||
    (metadata.pages ?? 1) > 1
  )
    throw Error("Unsupported image");
  return image
    .rotate()
    .resize(width, height, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer();
}

export async function storyBackground(
  req: Request,
  client: SupabaseClient,
  owner: string,
  path: string[],
) {
  const [, adventure, asset] = path;
  if (
    !z.uuid().safeParse(adventure).success ||
    !(
      (req.method === "POST" && path.length === 2) ||
      (req.method === "GET" &&
        path.length === 3 &&
        z.uuid().safeParse(asset).success)
    )
  )
    return reply(null, 400);
  const [row] = await db().execute(
    sql`select id from dungeon.adventures where id=${adventure} and owner_id=${owner} and not archived`,
  );
  if (!row) return reply(null, 404);
  const bucket = client.storage.from("story-maps");
  if (req.method === "GET") {
    const { data, error } = await bucket.download(
      owner + "/" + asset + ".webp",
    );
    if (error) return reply(null, 404);
    return new Response(data, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const length = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > maxMapBytes)
    return reply(null, 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length !== length) return reply(null, 400);
  const image = await normalizeImage(bytes).catch(() => null);
  if (!image || image.length > maxMapBytes) return reply(null, 422);
  const id = crypto.randomUUID();
  const { error } = await bucket.upload(owner + "/" + id + ".webp", image, {
    contentType: "image/webp",
  });
  return error ? reply(null, 503) : reply({ id });
}

// Re-encode owner uploads before sharing them, including files written directly to Storage.
export async function prepareImages(
  ids: string[],
  owner: string,
  client?: SupabaseClient,
) {
  if (!client) throw Error("Missing Storage session");
  const bucket = client.storage.from("story-maps");
  const images = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 4) {
    await Promise.all(
      ids.slice(i, i + 4).map(async (id) => {
        const { data } = await bucket.download(owner + "/" + id + ".webp");
        if (!data || data.size > maxMapBytes) throw Error("Missing image");
        const image = await normalizeImage(
          new Uint8Array(await data.arrayBuffer()),
          1440,
          1440,
        );
        images.set(id, image.toString("base64"));
      }),
    );
  }
  return images;
}
