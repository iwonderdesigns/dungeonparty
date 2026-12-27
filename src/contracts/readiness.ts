export type FixTarget =
  | { kind: "overview" | "map" | "things" }
  | { kind: "thing"; id: string; item: boolean }
  | { kind: "scene"; id: string }
  | { kind: "object"; id: string; piece: string }
  | { kind: "action" | "route"; id: string; index: number };

export type Finding = {
  location: string;
  message: string;
  target: FixTarget;
};
