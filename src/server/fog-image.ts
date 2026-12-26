import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Draft } from "../contracts/adventure";
import { atlasLayout, type Atlas } from "../contracts/fog";
import { imageSize, layoutFor, polygonPoints } from "../engine/fog";
const sharp = createRequire(process.cwd() + "/package.json")(
  "sharp",
) as typeof import("sharp").default;

const valley = () => readFile(process.cwd() + "/src/app/adventures/valley.svg");

export async function pinAtlas(
  d: Draft,
  owner: string,
  client?: SupabaseClient,
) {
  if (!d.storyBackground) {
    const tile = await sharp(await valley())
      .png()
      .toBuffer();
    return {
      layout: atlasLayout.parse({ ...layoutFor(d), tiled: true }),
      artwork: tile.toString("base64"),
    };
  }
  const file = await client?.storage
    .from("story-maps")
    .download(owner + "/" + d.storyBackground + ".webp");
  if (!file?.data)
    throw Error(
      "The story background is unavailable. Replace it or reset the background.",
    );
  const bytes = Buffer.from(await file.data.arrayBuffer());
  if (bytes.toString("ascii", 8, 12) !== "WEBP")
    throw Error("Invalid story background.");
  const meta = await sharp(bytes, { limitInputPixels: 12003200 }).metadata();
  if (meta.format !== "webp" || (meta.pages ?? 1) > 1)
    throw Error("Invalid story background.");
  return {
    layout: atlasLayout.parse(layoutFor(d, imageSize(meta.width, meta.height))),
    artwork: bytes.toString("base64"),
  };
}

export async function renderAtlas(
  layout: Atlas,
  artwork: string | null,
  visible?: boolean[],
) {
  const { width, height, regions } = layout;
  const layers: import("sharp").OverlayOptions[] = [];
  if (artwork && !layout.tiled) {
    const input = Buffer.from(artwork, "base64");
    const source = sharp(input);
    const meta = await source.metadata();
    const size = imageSize(meta.width, meta.height);
    const resized = size.width !== meta.width || size.height !== meta.height;
    layers.push({
      input: resized
        ? await source
            .resize(size.width, size.height, { fit: "fill" })
            .png()
            .toBuffer()
        : input,
      left: 0,
      top: 0,
    });
  } else {
    layers.push({
      input: artwork ? Buffer.from(artwork, "base64") : await valley(),
      tile: true,
      gravity: "northwest",
    });
  }
  if (visible && regions.length) {
    const shapes = regions
      .map((r, i) =>
        visible[i]
          ? `<polygon points="${polygonPoints(r.polygon)}" fill="white" fill-rule="evenodd"/>`
          : "",
      )
      .join("");
    layers.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`,
      ),
      blend: "dest-in",
    });
  }
  // Flatten before encoding. Hidden RGB data must never survive under transparency.
  const { data, info } = await sharp({
    create: { width, height, channels: 4, background: "#e9d5a0" },
  })
    .composite(layers)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sharp(data, { raw: info })
    .flatten({ background: "#171627" })
    .png()
    .toBuffer();
}

export async function atlasResponse(...args: Parameters<typeof renderAtlas>) {
  const data = await renderAtlas(...args);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
