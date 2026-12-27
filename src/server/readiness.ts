import { thingKey, thingNameError, type Draft } from "../contracts/adventure";
import type { Finding, FixTarget } from "../contracts/readiness";
import type { Interaction } from "../contracts/action";
import { actionSkill, collectionProblem } from "./compile";
import { routeCoverage } from "../engine/content";

// Only diagnose a rejected draft. Compilation remains the gate for hosting.
export function readinessIssues(d: Draft, failure: string): Finding[] {
  const issues: Finding[] = [];
  function add(location: string, message: string, target: FixTarget) {
    issues.push({ location, message, target });
  }
  const scenes = new Set(d.scenes.map((s) => s.id));
  if (!d.title.trim())
    add("Overview", "Give the adventure a title.", { kind: "overview" });
  if (!scenes.has(d.entry))
    add("Overview", "Choose an opening scene.", { kind: "overview" });
  d.regions?.forEach((r, i) => {
    const location = "Fog of War · " + (r.name.trim() || "Region " + (i + 1));
    if (!r.name.trim()) add(location, "Name this fog region.", { kind: "map" });
    if (r.trigger !== "enter" && r.trigger !== "complete") return;
    if (!r.scenes.length || r.scenes.some((id) => !scenes.has(id)))
      add(
        location,
        "Choose a scene to reveal this region or set it to GM only.",
        { kind: "map" },
      );
  });
  const names = new Map<string, string>();
  d.things.forEach((t, i) => {
    const name = thingKey(t.name);
    const error = thingNameError(name, names.values());
    if (error || names.has(t.id))
      add(
        (t.item ? "Item" : "Fact") + " " + (i + 1) + " · " + t.name,
        error || "Replace the duplicate entry.",
        { kind: "thing", id: t.id, item: t.item },
      );
    names.set(t.id, name);
  });
  const missing = (id?: string) => !!id && !names.has(id);
  const items = new Set(d.things.filter((t) => t.item).map((t) => t.id));
  const { reached, finish } = routeCoverage(
    d.entry,
    d.scenes.map((s) => ({ ...s, terminal: s.ending })),
  );
  // Avoid cascading warnings upstream of an unfinished route.
  const routesComplete = d.scenes.every(
    (s) =>
      s.ending || (s.exits.length && s.exits.every((e) => scenes.has(e.to))),
  );
  d.scenes.forEach((s, i) => {
    const location = s.name.trim() || "Scene " + (i + 1);
    const scene = { kind: "scene", id: s.id } as const;
    if (!s.name.trim()) add(location, "Give this scene a name.", scene);
    if (!s.read.trim()) add(location, "Add narration in Read aloud.", scene);
    if (s.ending && (s.actions.length || s.exits.length))
      add(
        location,
        "Remove the actions and routes or clear the ending setting.",
        scene,
      );
    if (!s.ending && !s.exits.length)
      add(location, "Add a route or mark this scene as an ending.", scene);
    if (scenes.has(d.entry) && !reached.has(s.id))
      add(location, "Connect a route from a reachable scene to this one.", {
        kind: "map",
      });
    else if (s.exits.length && !finish.has(s.id) && routesComplete)
      add(location, "Add a route that leads to an ending.", scene);
    if (!s.ending)
      s.exits.forEach((r, index) => {
        const target = { kind: "route", id: s.id, index } as const;
        const label = location + " · Route " + (index + 1);
        if (!r.label.trim()) add(label, "Name this route.", target);
        if (!scenes.has(r.to))
          add(label, "Choose a destination scene.", target);
        if (missing(r.when))
          add(
            label,
            "Replace the missing item or fact in the requirement.",
            target,
          );
      });
    function action(a: Interaction, label: string, target: FixTarget) {
      if (!a.label.trim()) add(label, "Name this action.", target);
      if (a.ability && !actionSkill(a))
        add(label, "Choose a skill and a difficulty from 1 to 30.", target);
      const outcomes = [a.onSuccess, ...(a.ability ? [a.onFailure] : [])];
      const rewards = [a.effect, a.ability ? a.loss : ""];
      if ([a.when, ...rewards].some(missing))
        add(label, "Replace the missing item or fact.", target);
      for (const outcome of outcomes) {
        if (outcome?.spend && !items.has(outcome.spend))
          add(label, "Choose an existing item to remove.", target);
        else if (outcome?.spend && rewards.includes(outcome.spend))
          add(label, "Choose different items to give and remove.", target);
        if (
          outcome?.reveal &&
          !s.sceneMap?.pieces.some((p) => p.id === outcome.reveal)
        )
          add(label, "Choose an existing object to reveal.", target);
      }
    }
    if (!s.ending)
      s.actions.forEach((a, index) =>
        action(a, location + " · Action " + (index + 1), {
          kind: "action",
          id: s.id,
          index,
        }),
      );
    s.sceneMap?.pieces.forEach((p, index) => {
      const target = { kind: "object", id: s.id, piece: p.id } as const;
      const label =
        location + " · " + (p.name.trim() || "Object " + (index + 1));
      if (!p.name.trim()) add(label, "Name this object.", target);
      if (p.link && !items.has(p.link.item))
        add(label, "Choose an item for this object.", target);
      else if (
        p.link?.mode === "action" &&
        !s.actions.some((a) => a.effect === p.link?.item)
      )
        add(
          label,
          "Add a scene action that gives the linked item or change the link.",
          target,
        );
      if (s.ending && (p.inspect || (p.link && p.link.mode !== "inspect")))
        add(
          label,
          "Remove interactions and collection links from an ending.",
          target,
        );
      if (p.inspect) action(p.inspect, label + " · Inspect", target);
      if (p.collect && p.link?.mode === "collect") {
        const problem = collectionProblem(p.collect, p.link.item);
        if (problem) add(label, problem + ".", target);
        if (p.collect.inspection && !p.inspect)
          add(
            label,
            "Add an inspection before requiring one for collection.",
            target,
          );
        action(p.collect, label + " · Collect", target);
      }
    });
  });
  if (issues.length) return issues;
  // Keep less common engine errors actionable even when they lack a draft path.
  const scene =
    d.scenes.find(
      (s) =>
        failure.startsWith(s.id + " · ") ||
        failure.startsWith("scenes." + s.id + ":"),
    ) ?? d.scenes[Number(failure.match(/^scenes\.(\d+)\./)?.[1])];
  if (scene)
    add(scene.name, failure.replace(/^.*?( · |: )/, ""), {
      kind: "scene",
      id: scene.id,
    });
  else if (/^(items|facts|things)\b/.test(failure))
    add("Items & Facts", failure, { kind: "things" });
  else add("Overview", failure, { kind: "overview" });
  return issues;
}
