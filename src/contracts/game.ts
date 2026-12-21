import { z } from "zod";
export const id = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
  .refine((x) => x !== "prototype" && !Object.hasOwn(Object.prototype, x));
const envelope = {
  commandId: z.uuid(),
  observedSeq: z.string().regex(/^(0|[1-9]\d{0,15})$/),
  sceneVisit: z.int().positive(),
};
export const command = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("recruit"),
    kind: z.int().nonnegative(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("lead"),
    index: z.int().min(0).max(5),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("help"),
    index: z.int().min(0).max(5),
  }),
  z.strictObject({ ...envelope, type: z.literal("battle"), choice: id }),
  z.strictObject({ ...envelope, type: z.literal("propose"), action: id }),
  z.strictObject({
    ...envelope,
    type: z.literal("confirm"),
    proposalId: z.uuid(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("advance"),
    exit: z.int().nonnegative(),
  }),
  z.strictObject({ ...envelope, type: z.literal("reset") }),
]);
export type Command = z.infer<typeof command>;
export type Role = "guest" | "dm";
export type View = {
  title: string;
  role: Role;
  observedSeq: string;
  sceneVisit: number;
  read: string;
  terminal: boolean;
  actions: { id: string; label: string }[];
  exits: { index: number; label: string }[];
  pack: string[];
  pending?: { proposalId: string; label: string };
  note?: string;
  party?: {
    choices: { name: string; hp: number; ac: number; attack: string }[];
    heroes: string[];
    lead: number;
    seat?: number;
    ready: boolean;
    canAdd: boolean;
    log: string;
    challenge?: string;
    combat?: {
      round: number;
      turn: string;
      zones: string[];
      pulse: string;
      choices: { id: string; label: string }[];
    };
  };
  updates?: string[];
};
