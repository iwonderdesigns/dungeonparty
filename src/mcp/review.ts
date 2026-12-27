import { z } from "zod";
import type { Draft } from "../contracts/adventure";
import { compile } from "../server/compile";
import { references } from "./edits";

export function artwork(d: Draft) {
  const used = new Set<string>();
  function add(value?: string) {
    if (value) used.add(value);
  }
  add(d.storyBackground);
  for (const object of d.customObjects ?? []) add(object.image);
  for (const t of d.things) add(t.image);
  for (const s of d.scenes) {
    add(s.image);
    for (const piece of s.sceneMap?.pieces ?? []) add(piece.image);
    for (const a of [
      ...s.actions,
      ...(s.sceneMap?.pieces ?? []).flatMap((p) => [p.inspect, p.collect]),
    ]) {
      add(a?.beforeImage);
      add(a?.successImage);
      add(a?.failureImage);
    }
  }
  return used;
}

export function review(
  d: Draft,
  key: string,
  revision: number,
  missing: string[] = [],
) {
  const issues: {
    severity: "error" | "warning";
    target: string;
    message: string;
  }[] = [];
  function report(
    target: string,
    message: string,
    severity: "error" | "warning" = "error",
  ) {
    issues.push({ target, message, severity });
  }
  for (const asset of missing)
    report(asset, "Replace or detach unavailable artwork");
  for (const message of references(d)) report("references", message);
  if (!d.scenes.some((s) => s.ending))
    report("adventure", "Mark at least one scene as an ending");
  const reached = new Set([d.entry]),
    available = new Set([""]);
  // Optimistic closure. Ignore mutually exclusive choices and consumed items.
  let count = -1;
  while (count !== available.size + reached.size) {
    count = available.size + reached.size;
    for (const s of d.scenes) {
      if (!reached.has(s.id)) continue;
      const pieces = s.sceneMap?.pieces ?? [];
      for (const p of pieces)
        if (p.link?.mode === "collect" && available.has(p.collect?.when ?? ""))
          available.add(p.link.item);
      for (const a of [
        ...s.actions,
        ...pieces.flatMap((p) => [p.inspect, p.collect]),
      ]) {
        if (a && available.has(a.when)) {
          available.add(a.effect);
          if (a.ability) available.add(a.loss);
        }
      }
      for (const r of s.exits) if (available.has(r.when)) reached.add(r.to);
    }
  }
  for (const s of d.scenes) {
    if (!reached.has(s.id))
      report(
        s.id,
        "Check incoming routes and prerequisites. Scene appears unreachable.",
        "warning",
      );
    if (!s.read.trim() || !s.name.trim())
      report(s.id, "Add a name and read-aloud narration");
    if (s.ending && (s.actions.length || s.exits.length))
      report(s.id, "Remove actions and routes from this ending");
    if (!s.ending && !s.exits.length)
      report(s.id, "Add a route or mark as ending");
    for (const a of [
      ...s.actions,
      ...s.exits,
      ...(s.sceneMap?.pieces ?? []).flatMap((p) => [p.inspect, p.collect]),
    ])
      if (a?.when && !available.has(a.when))
        report(
          s.id,
          "Provide a way to obtain " + a.when + " before " + a.label,
          "warning",
        );
  }
  try {
    compile(d, key, revision);
  } catch (error) {
    if (error instanceof z.ZodError) {
      for (const i of error.issues.slice(0, 20))
        report(i.path.join("."), i.message);
    } else
      report(
        "compiler",
        error instanceof Error ? error.message : "Check campaign structure",
      );
  }
  return {
    valid: !issues.some((i) => i.severity === "error"),
    issues,
    coverage:
      "Structural and optimistic reachability checks only. Conditional paths are not proven playable.",
  };
}
