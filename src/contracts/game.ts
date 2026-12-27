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
export const ability = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
export const abilityNames: Record<z.infer<typeof ability>, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};
export const rollSides = [4, 6, 8, 10, 12, 20] as const;
export const maxDice = 12;
// The GM chooses these. The server rolls when the chosen player accepts.
const rollTerms = z.strictObject({
  hero: z.int().min(0).max(5),
  ability: ability.optional(),
  dc: z.int().min(1).max(100).optional(),
  dice: z.array(z.literal(rollSides)).min(1).max(maxDice),
  reason: z.string().trim().min(1).max(100).optional(),
});
export const rollRequest = rollTerms.extend({ requestId: z.uuid() });
/** Group dice for display, such as 2d6 + 1d8. */
export function diceNotation(dice: readonly number[]) {
  const counts = new Map<number, number>();
  for (const sides of dice) counts.set(sides, (counts.get(sides) ?? 0) + 1);
  return [...counts].map(([sides, n]) => n + "d" + sides).join(" + ");
}
export const rehearsalRegion = z.strictObject({
  ...envelope,
  type: z.literal("setRegion"),
  region: z.int().min(0).max(99),
  visible: z.boolean(),
});
export type RehearsalRegion = z.infer<typeof rehearsalRegion>;
export const command = z.discriminatedUnion("type", [
  z.strictObject({
    ...envelope,
    type: z.literal("rotateMapPiece"),
    piece: id,
    direction: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("moveMapPiece"),
    piece: id,
    x: z.int().nonnegative(),
    y: z.int().nonnegative(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("setMapVisibility"),
    piece: id,
    hidden: z.boolean(),
  }),
  z.strictObject({ ...envelope, type: z.literal("collectMapItem"), piece: id }),
  z.strictObject({ ...envelope, type: z.literal("resetMapPositions") }),
  z.strictObject({
    ...envelope,
    type: z.literal("recruit"),
    kind: z.int().nonnegative(),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal("dismiss"),
    index: z.int().min(0).max(5),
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
  rollTerms.extend({ ...envelope, type: z.literal("requestRoll") }),
  z.strictObject({ ...envelope, type: z.literal("roll"), requestId: z.uuid() }),
  z.strictObject({
    ...envelope,
    type: z.literal("cancelRoll"),
    requestId: z.uuid(),
  }),
  z.strictObject({ ...envelope, type: z.literal("reset") }),
]);
export type Command = z.infer<typeof command>;
export type Role = "guest" | "dm";
// A command can resolve a check and then roll initiative.
export const rollEvent = z.strictObject({
  seq: envelope.observedSeq,
  kind: z.enum(["check", "attack", "save", "initiative", "request"]),
  dice: z
    .array(
      z
        .strictObject({
          sides: z.int().min(2).max(20),
          value: z.int().positive(),
          label: z.string().optional(),
        })
        .refine((d) => d.value <= d.sides),
    )
    .min(1)
    .max(maxDice),
  passed: z.boolean().optional(),
  total: z.int().optional(),
  dc: z.int().optional(),
  skill: id.optional(),
  text: z.string().optional(),
  roller: z.string().optional(),
});
export type RollEvent = z.infer<typeof rollEvent>;
export const inspectionResult = z.strictObject({
  seq: envelope.observedSeq,
  object: z.string(),
  followUp: z.boolean().optional(),
  narration: z.string().optional(),
  passed: z.boolean(),
  unlocked: z.array(z.string()),
});
export type JournalEntry = {
  inspection?: z.infer<typeof inspectionResult>;
  rolls?: RollEvent[];
  failureImage?: string;
  successImage?: string;
  place: string;
  actor: string;
  action: string;
  result: string;
};
export type HeroSheet = {
  name: string;
  /** Ancestry, class and appearance, when the hero has a profile. */
  detail?: string;
  hp: number;
  maximum: number;
  ac: number;
  potion: boolean;
  guard: boolean;
  stats: Record<string, number>;
  trained: string[];
  attack: string;
  damage: string;
  range: string;
  position?: string;
};
export const actionGlyph = z.enum([
  "hand",
  "run",
  "search",
  "observe",
  "talk",
  "read",
  "unlock",
  "collect",
  "attack",
  "defend",
  "magic",
  "heal",
  "fire",
  "track",
  "roll",
  "take",
]);
export type Glyph = z.infer<typeof actionGlyph>;
export type ActionSummary = {
  beforeImage?: string;
  glyph?: Glyph;
  id: string;
  label: string;
  hint?: string;
  check?: string;
};
export const itemDescription = z.strictObject({
  description: z.string().max(1800).optional(),
  gmDescription: z.string().max(1800).optional(),
});
export type ItemDescription = z.infer<typeof itemDescription>;
export type View = {
  itemDescriptions?: Record<string, ItemDescription>;
  image?: string;
  itemImages?: Record<string, string>;
  sceneMap?: import("./maps").MapView;
  goal?: string;
  location: string;
  route: { name: string; x: number; y: number }[];
  history: JournalEntry[];
  earlierOmitted: boolean;
  guide?: (ActionSummary & {
    clues: number[];
    success: string;
    failure?: string;
  })[];
  discoveries?: {
    title: string;
    cue: string;
    truth: string;
    trigger: string;
    status?: string;
    related: boolean;
  }[];
  ruling?: { success: string; failure?: string };
  title: string;
  role: Role;
  observedSeq: string;
  sceneVisit: number;
  read: string;
  illustration?: { asset: string; alt: string; width: number; height: number };
  terminal: boolean;
  actions: ActionSummary[];
  leadMoves?: ActionSummary[];
  exits: { index: number; label: string }[];
  pack: string[];
  pending?: ActionSummary & { proposalId: string };
  rollRequest?: z.infer<typeof rollRequest> & {
    name: string;
    modifier: number;
    /** This viewer can roll it. */
    mine: boolean;
  };
  note?: string;
  party?: {
    choices: { name: string; hp: number; ac: number; attack: string }[];
    sheets: (HeroSheet | null)[];
    lead: number;
    helper?: number;
    leadName?: string;
    seat?: number;
    ready: boolean;
    canAdd: boolean;
    canRemove: boolean;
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

export const ancestry = [
  "Human",
  "Elf",
  "Dwarf",
  "Halfling",
  "Gnome",
  "Orc",
] as const;
export const appearance = [
  "Amber cloak",
  "Silver crown",
  "Violet hood",
  "Jade armor",
  "Crimson scarf",
  "Blue robes",
] as const;
export const profile = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(28)
    .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'\-]*$/u),
  ancestry: z.enum(ancestry),
  appearance: z.enum(appearance),
});
export type Profile = z.infer<typeof profile>;
