import { z } from "zod";
import { actionGlyph, id } from "./game";
const text = z.string().max(1800);
const ref = z.union([id, z.literal("")]);
const consequences = z.strictObject({
  damage: z.int().min(0).max(100).optional(),
  spend: ref.optional(),
  reveal: ref.optional(),
  encounter: z.boolean().optional(),
});
export const actionDraft = z.strictObject({
  failureImage: z.uuid().optional(),
  onSuccess: consequences.optional(),
  onFailure: consequences.optional(),
  glyph: actionGlyph.optional(),
  beforeImage: z.uuid().optional(),
  successImage: z.uuid().optional(),
  label: text,
  when: ref,
  skill: text,
  ability: z.enum(["", "str", "dex", "con", "int", "wis", "cha"]),
  dc: z.number(),
  success: text,
  failure: text,
  effect: ref,
  loss: ref,
});

export const interaction = actionDraft.extend({
  retry: z.boolean().optional(),
  collectOnFailure: z.boolean().optional(),
  inspection: z.enum(["required", "advantage"]).optional(),
});
export type Interaction = z.infer<typeof interaction>;
