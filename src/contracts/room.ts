import { z } from "zod";
import { command, id, type View } from "./game";

const secret = z.string().regex(/^[a-f0-9]{48}$/);
const invite = z.string().regex(/^[a-f0-9]{16}$/);
export const admission = z
  .discriminatedUnion("type", [
    z.strictObject({ type: z.literal("rooms"), campaign: id, invite, secret }),
    z.strictObject({ type: z.literal("join"), invite, secret }),
    z.strictObject({ type: z.literal("recover"), previous: secret, secret }),
  ])
  .refine((x) => x.type !== "recover" || x.previous !== x.secret);
export type Admission = z.infer<typeof admission>;
export const move = z.union([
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
};
