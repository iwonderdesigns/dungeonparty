import { useState } from "react";
import type { Draft } from "../../contracts/adventure";
import type { Point, Region } from "../../contracts/fog";
import { arrive, atlasView, layoutFor } from "../../engine/fog";
import { VertexHandles } from "./vertex-handles";
import { AtlasLayer } from "../atlas-layer";

// Split a nearby edge in polygon order. Else continue from the last corner.
function insertionIndex(points: Point[], p: Point, tolerance: number) {
  let index = points.length;
  if (points.length < 3) return index;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return;
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared;
    if (t <= 0 || t >= 1) return;
    const distance = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (distance < tolerance) {
      tolerance = distance;
      index = i + 1;
    }
  });
  return index;
}

export function useFogEditor(
  draft: Draft,
  selected: string,
  zoom: number,
  save: (regions: Region[]) => void,
) {
  const regions = draft.regions ?? [];
  const [active, setActive] = useState(false);
  const [choice, pick] = useState(0);
  const index = Math.max(0, Math.min(choice, regions.length - 1));
  const [history, setHistory] = useState<Point[][]>([]);
  const [corner, selectCorner] = useState<number>();
  const [moving, setMoving] = useState<Point[]>();
  const [drawing, start] = useState<"new" | "replace">();
  const [route, travel] = useState<string[]>([]);
  const preview = route.length > 0;
  const region = regions[index];
  const points = history.at(-1) ?? region?.polygon ?? [];
  const vertices = moving ?? points;
  function begin(mode?: "new" | "replace") {
    setHistory(
      mode === "new" ? [[]] : mode === "replace" ? [region.polygon] : [],
    );
    selectCorner(undefined);
    setMoving(undefined);
    start(mode);
  }
  function edit(next: Point[]) {
    if (!drawing) start("replace");
    setHistory([...(history.length ? history.slice(-63) : [points]), next]);
    setMoving(undefined);
  }
  function remove(i: number) {
    selectCorner(undefined);
    edit(points.filter((_, n) => i !== n));
  }
  function toggle() {
    setActive(!active);
    travel([]);
    begin(!active && !regions.length ? "new" : undefined);
    pick(0);
  }
  function add(point: Point) {
    if (!drawing || vertices.length >= 64) return;
    const x = Math.max(0, Math.min(2480, Math.round(point.x)));
    const y = Math.max(0, Math.min(4840, Math.round(point.y)));
    if (points.some((p) => p.x === x && p.y === y)) return;
    const i =
      drawing === "replace"
        ? insertionIndex(points, { x, y }, 10 / zoom)
        : points.length;
    selectCorner(i);
    edit([...points.slice(0, i), { x, y }, ...points.slice(i)]);
  }
  function update(change: Partial<Region>) {
    save(regions.map((r, i) => (i === index ? { ...r, ...change } : r)));
  }
  function finish() {
    if (drawing === "replace" && region) update({ polygon: vertices });
    else {
      save([
        ...regions,
        {
          name: "Region " + (regions.length + 1),
          polygon: vertices,
          trigger: "enter",
          scenes: [selected],
        },
      ]);
      pick(regions.length);
    }
    begin();
  }
  if (!active) return { active, toggle, add };
  const path = preview ? route : [draft.entry];
  const scene = (id: string) => draft.scenes.find((s) => s.id === id);
  const current = scene(path.at(-1)!) ?? draft.scenes[0];
  const layout = layoutFor(draft);
  if (drawing === "replace")
    layout.regions = regions.map((r, i) =>
      i === index ? { ...r, polygon: vertices } : r,
    );
  let fog = arrive(regions, path[0], !!scene(path[0])?.ending);
  for (let i = 1; i < path.length; i++)
    fog = arrive(regions, path[i], !!scene(path[i])?.ending, fog, path[i - 1]);
  const gm = atlasView(layout, fog, path.slice(-100), true);
  const map = preview
    ? {
        ...atlasView(layout, fog, path.slice(-100), false),
        controls: gm.controls,
      }
    : gm;
  const area = vertices.reduce((a, p, i) => {
    const q = vertices[(i + 1) % vertices.length];
    return a + p.x * q.y - p.y * q.x;
  }, 0);
  const layer = (
    <AtlasLayer
      map={map}
      shade={preview ? "player" : "gm"}
      vertices={drawing ? vertices : undefined}
      selected={drawing === "new" ? undefined : index}
    />
  );
  const handles = !preview && (
    <VertexHandles
      points={vertices}
      zoom={zoom}
      selected={corner}
      select={(i) => {
        if (!drawing) begin("replace");
        selectCorner(i);
      }}
      move={(i, p, finish) => {
        const next = points.map((q, n) => (n === i ? p : q));
        if (!finish) setMoving(next);
        else if (points[i].x !== p.x || points[i].y !== p.y) edit(next);
        else setMoving(undefined);
      }}
      remove={remove}
      cancel={() => setMoving(undefined)}
    />
  );
  const panel = (
    <div className="fog-tools">
      <div className="story-inspector-heading">
        <strong>{preview ? "Player preview" : "Fog of war"}</strong>
        {!drawing && <button onClick={toggle}>Done</button>}
      </div>
      {preview ? (
        <>
          <small>Current scene</small>
          <h3>{current.name}</h3>
          <p>
            Follow a route to preview the reveal. Item and fact requirements are
            ignored here.
          </p>
          {current.exits.map(
            (e, i) =>
              scene(e.to) && (
                <button key={i} onClick={() => travel([...path, e.to])}>
                  {e.label || scene(e.to)?.name}
                </button>
              ),
          )}
          {current.ending && <p>Adventure complete</p>}
          <button onClick={() => travel([draft.entry])}>Restart preview</button>
          <button onClick={() => travel([])}>Edit regions</button>
        </>
      ) : drawing ? (
        <>
          <small>{drawing === "new" ? "New region" : "Redraw region"}</small>
          <p>
            Drag a corner to move it or select it to delete it.{" "}
            {drawing === "replace"
              ? "Click an edge to insert a corner."
              : "Click the map to add a corner."}
          </p>
          <strong>{vertices.length} / 64 corners</strong>
          <div>
            <button
              disabled={corner === undefined}
              onClick={() => {
                if (corner !== undefined) remove(corner);
              }}
            >
              Delete corner
            </button>
            <button
              disabled={history.length < 2}
              onClick={() => {
                setHistory(history.slice(0, -1));
                selectCorner(undefined);
              }}
            >
              Undo edit
            </button>
            <button
              disabled={!vertices.length}
              onClick={() => {
                edit([]);
                selectCorner(undefined);
              }}
            >
              Clear corners
            </button>
            <button onClick={() => begin()}>Cancel</button>
          </div>
          {(vertices.length < 3 || !area) && (
            <p>Add at least three corners that enclose an area.</p>
          )}
          <button
            className="gold"
            disabled={vertices.length < 3 || !area}
            onClick={finish}
          >
            Finish region
          </button>
        </>
      ) : (
        <>
          <button
            className="gold"
            disabled={regions.length >= 100}
            onClick={() => begin("new")}
          >
            Draw region
          </button>
          <button
            disabled={!regions.length}
            onClick={() => travel([draft.entry])}
          >
            Preview as player
          </button>
          {!regions.length ? (
            <p>
              Draw a region to enable fog. Everything outside revealed regions
              stays hidden.
            </p>
          ) : (
            <p>
              Bright areas are visible on arrival at the opening scene. Dim
              areas start hidden.
            </p>
          )}
          {regions.length > 0 && (
            <label>
              Region
              <select
                value={index}
                onChange={(e) => pick(Number(e.target.value))}
              >
                {regions.map((r, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {region && (
            <>
              <label>
                Region name
                <input
                  value={region.name}
                  maxLength={60}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                Reveal
                <select
                  value={region.trigger}
                  onChange={(e) =>
                    update({ trigger: e.target.value as Region["trigger"] })
                  }
                >
                  <option value="start">Visible from the start</option>
                  <option value="enter">On entering a scene</option>
                  <option value="complete">On completing a scene</option>
                  <option value="manual">GM only</option>
                </select>
              </label>
              {(region.trigger === "enter" ||
                region.trigger === "complete") && (
                <fieldset>
                  <legend>Any selected scene</legend>
                  {draft.scenes.map((s, i) => (
                    <label key={s.id} className="fog-scene">
                      <input
                        type="checkbox"
                        checked={region.scenes.includes(s.id)}
                        onChange={(e) =>
                          update({
                            scenes: e.target.checked
                              ? [...region.scenes, s.id]
                              : region.scenes.filter((id) => id !== s.id),
                          })
                        }
                      />
                      {s.name || "Scene " + (i + 1)}
                    </label>
                  ))}
                  {!region.scenes.length && (
                    <p role="alert">Choose at least one scene.</p>
                  )}
                </fieldset>
              )}
              <button onClick={() => begin("replace")}>Redraw</button>
              <button
                onClick={() => {
                  save(regions.filter((_, i) => i !== index));
                  pick(Math.max(0, index - 1));
                }}
              >
                Delete region
              </button>
              <p>
                Reveals accumulate. The GM can reveal or conceal regions in
                Journey.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
  return { active, toggle, add, layer, handles, panel, drawing, preview };
}
