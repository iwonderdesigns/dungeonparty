import { createRequire } from "node:module";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Draft } from "../contracts/adventure";
import { maxMapBytes } from "../contracts/adventure";
import { layout } from "../contracts/maps";
import { layoutFor, imageSize, polygonPoints } from "../engine/fog";
import { renderAtlas } from "../server/fog-image";
import { storyBackground } from "../server/story-background";
import { findScene, Problem } from "./edits";

const sharp = createRequire(process.cwd() + "/package.json")(
  "sharp",
) as typeof import("sharp").default;
export async function download(url: string) {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !/(^|\.)(oaiusercontent\.com|chatgpt\.com|openai\.com)$/.test(u.hostname)
  )
    throw new Problem("Use a ChatGPT attachment");
  const response = await fetch(u, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok || !response.body) throw new Problem("Reattach the file");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxMapBytes) throw new Problem("Image exceeds 4 MiB");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks);
}
export async function upload(
  client: SupabaseClient,
  owner: string,
  id: string,
  bytes: Buffer,
) {
  const req = new Request("http://localhost", {
    method: "POST",
    body: new Uint8Array(bytes),
    headers: { "content-length": String(bytes.length) },
  });
  const res = await storyBackground(req, client, owner, [
    "story-background",
    id,
  ]);
  if (!res.ok)
    throw new Problem(
      "Upload failed. Use a still PNG, JPEG or WebP up to 4 MiB and 32 megapixels.",
    );
  return (await res.json()).id as string;
}
export async function unavailable(
  client: SupabaseClient,
  owner: string,
  assets: string[],
) {
  const missing: string[] = [];
  for (let i = 0; i < assets.length; i += 5)
    await Promise.all(
      assets.slice(i, i + 5).map(async (asset) => {
        const result = await client.storage
          .from("story-maps")
          .exists(owner + "/" + asset + ".webp");
        if (!result.data) missing.push(asset);
      }),
    );
  return missing;
}
const label = (x: number, y: number, value: string) =>
  `<text x="${x}" y="${y}" font-family="sans-serif" font-weight="bold" font-size="15" fill="white" stroke="#121927" stroke-width="3" paint-order="stroke">${value}</text>`;
export async function preview(
  d: Draft,
  client: SupabaseClient,
  owner: string,
  scene?: string,
) {
  let svg = "",
    width,
    height,
    base: Buffer | undefined,
    map;
  if (scene) {
    const m = findScene(d, scene).sceneMap ?? layout();
    map = m;
    width = m.width * 32;
    height = m.height * 32;
    const colors = [
      "#709957",
      "#a78156",
      "#747481",
      "#b88c65",
      "#4881b0",
      "#e7cc87",
      "#b2a392",
    ];
    const build = [
      "",
      "#413745",
      "#854423",
      "#85daf1",
      "#c5a06d",
      "#c57838",
      "#dfd9c6",
    ];
    for (let y = 0; y < m.height; y++)
      for (let x = 0; x < m.width; x++) {
        const t = Number(m.build[y][x]);
        svg += `<rect x="${x * 32}" y="${y * 32}" width="32" height="32" stroke="#242332" stroke-opacity=".25" fill="${build[t] || colors[Number(m.ground[y][x])]}"/>`;
      }
    m.starts.forEach(
      (p, i) => (svg += label(p.x * 32 + 4, p.y * 32 + 20, "H" + (i + 1))),
    );
    m.pieces.forEach((p, i) => {
      svg += `<rect x="${p.x * 32 + 1}" y="${p.y * 32 + 1}" width="${p.w * 32 - 2}" height="${p.h * 32 - 2}" rx="6" fill="${p.hidden ? "#7e417f" : "#263349"}" stroke="#f4cf63"/>`;
      svg += label(p.x * 32 + 3, p.y * 32 + 20, String(i));
    });
  } else {
    let bytes: Buffer | undefined, art;
    if (d.storyBackground) {
      const f = await client.storage
        .from("story-maps")
        .download(owner + "/" + d.storyBackground + ".webp");
      if (!f.data) throw new Problem("Replace the missing story background");
      bytes = Buffer.from(await f.data.arrayBuffer());
      const meta = await sharp(bytes).metadata();
      art = imageSize(meta.width, meta.height);
    }
    const a = layoutFor(d, art);
    map = a;
    width = a.width;
    height = a.height;
    base = await renderAtlas(a, bytes?.toString("base64") ?? null);
    for (const r of a.regions)
      svg += `<polygon points="${polygonPoints(r.polygon)}" stroke="#695798" stroke-width="3" fill="#443276" fill-opacity=".3"/>`;
    for (const [i, p] of a.pins.entries())
      for (const r of d.scenes[i].exits) {
        const dest = a.pins.find((q) => q.id === r.to);
        if (dest)
          svg += `<line x1="${p.x}" y1="${p.y}" x2="${dest.x}" y2="${dest.y}" stroke="#372a51" stroke-width="4"/>`;
      }
    for (const p of a.pins)
      svg += label(
        p.x,
        p.y,
        p.name.replace(/[<>&\x00-\x1f]/g, " ").slice(0, 30),
      );
  }
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg}</svg>`,
  );
  const image = base
    ? await sharp(base)
        .composite([{ input: overlay }])
        .png()
        .toBuffer()
    : overlay;
  return {
    map,
    image: (
      await sharp(image)
        .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer()
    ).toString("base64"),
  };
}
