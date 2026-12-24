import { z } from "zod";
import { id } from "./game";

export const point = z.strictObject({
  x: z.int().min(0).max(2480),
  y: z.int().min(0).max(4840),
});
export type Point = z.infer<typeof point>;
export const regions = z
  .array(
    z.strictObject({
      name: z.string().max(60),
      polygon: z.array(point).min(3).max(64),
      trigger: z.enum(["start", "enter", "complete", "manual"]),
      scenes: z.array(id).max(100),
    }),
  )
  .max(100);
export type Region = z.infer<typeof regions>[number];
export const atlasLayout = z.strictObject({
  tiled: z.boolean().optional(),
  width: z.int().min(1).max(2480),
  height: z.int().min(1).max(4840),
  pins: z.array(point.extend({ id, name: z.string().max(1800) })).max(100),
  regions,
});
export type Atlas = z.infer<typeof atlasLayout>;
export const fogState = z.strictObject({
  visible: z.array(z.boolean()).max(100),
  visited: z.array(id).max(100),
  version: z.int().nonnegative(),
});
export type FogState = z.infer<typeof fogState>;
export type AtlasView = {
  width: number;
  height: number;
  version: number;
  pins: (Point & { name: string; current: boolean })[];
  paths: [Point, Point][];
  controls?: { name: string; polygon: Point[]; visible: boolean }[];
};
export type FogIntent = { type: "setRegion"; region: number; visible: boolean };
