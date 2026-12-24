import type { AtlasView } from "./fog";
import { z } from "zod";
import {
  command,
  id,
  profile,
  type Profile,
  type HeroSheet,
  type View,
} from "./game";

const secret = z.string().regex(/^[a-f0-9]{48}$/);
const invite = z
  .string()
  .regex(/^[a-z0-9]{4}$/i)
  .toUpperCase();
const existingInvite = z.union([invite, z.string().regex(/^[a-f0-9]{16}$/)]);
export const admission = z
  .discriminatedUnion("type", [
    z.strictObject({ type: z.literal("rooms"), campaign: id, invite, secret }),
    z.strictObject({ type: z.literal("join"), invite: existingInvite, secret }),
    z.strictObject({ type: z.literal("recover"), previous: secret, secret }),
  ])
  .refine((x) => x.type !== "recover" || x.previous !== x.secret);
export type Admission = z.infer<typeof admission>;
const lobbyEnvelope = {
  commandId: z.uuid(),
  observedSeq: z.string().regex(/^(0|[1-9]\d{0,15})$/),
};
export const move = z.union([
  z.strictObject({
    ...lobbyEnvelope,
    type: z.enum(["ready", "reroll"]),
    kind: z.int().nonnegative(),
    profile,
  }),
  z.strictObject({ ...lobbyEnvelope, type: z.literal("edit") }),
  z.strictObject({
    ...lobbyEnvelope,
    type: z.literal("setRegion"),
    region: z.int().min(0).max(99),
    visible: z.boolean(),
  }),
  command.refine((c) => c.type !== "reset"),
  z.strictObject({
    type: z.enum(["start", "pause", "resume"]),
    commandId: z.uuid(),
    observedSeq: z.string().regex(/^(0|[1-9]\d{0,15})$/),
  }),
]);
export type Move = z.infer<typeof move>;
export type RoomVersion = {
  observedSeq: string;
  epoch: string;
  phase: "lobby" | "active" | "paused" | "ended";
};
export type RoomView = RoomVersion & {
  roomId: string;
  role: View["role"];
  title: string;
  guests: number;
  minimumGuests: number;
  scene?: View;
  atlas?: AtlasView;
  lobby?: {
    party: NonNullable<View["party"]>;
    options: HeroSheet[];
    draft?: { kind: number; profile: Profile; stats: HeroSheet["stats"] };
    prep?: { read: string; note?: string; discoveries?: View["discoveries"] };
  };
};
