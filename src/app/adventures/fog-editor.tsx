import { Field, SelectField } from "../field";
import { RouteGlyph } from "../action-glyph";
import { useState } from "react";
import type { EditHistory } from "./history-buttons";
import type { Draft } from "../../contracts/adventure";
import type { Point, Region } from "../../contracts/fog";
import { arrive, atlasView, layoutFor } from "../../engine/fog";
import { regionCorner, VertexHandles } from "./vertex-handles";
import { AtlasLayer } from "../atlas-layer";

// Place the number in the widest interior span near the top of the region.
// The top-left of a bounding box can lie outside a sloped or concave shape.
function numberPosition(polygon: Point[], zoom: number) {
  const inset = 24 / zoom;
  const ys = polygon.map((p) => p.y);
  const top = Math.min(...ys);
  const y = Math.min(top + inset, (top + Math.max(...ys)) / 2);
  const crossings: number[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    if (a.y > y !== b.y > y)
      crossings.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
  });
  crossings.sort((a, b) => a - b);
  let x = polygon[0].x;
  let widest = 0;
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const width = crossings[i + 1] - crossings[i];
    if (width > widest) {
      widest = width;
      x = crossings[i] + Math.min(inset, width / 2);
    }
  }
  return { left: x, top: y };
}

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
  const [undone, setUndone] = useState<Point[][]>([]);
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
    setUndone([]);
    selectCorner(undefined);
    setMoving(undefined);
    start(mode);
  }
  function edit(next: Point[]) {
    if (!drawing) start("replace");
    setHistory([...(history.length ? history.slice(-63) : [points]), next]);
    setUndone([]);
    setMoving(undefined);
  }
  // Previewing changes nothing, so its history is empty.
  const outline: EditHistory | undefined =
    drawing || preview
      ? {
          canUndo: history.length > 1,
          canRedo: undone.length > 0,
          undo() {
            if (history.length < 2) return;
            setUndone([...undone, points]);
            setHistory(history.slice(0, -1));
            selectCorner(undefined);
          },
          redo() {
            const next = undone.at(-1);
            if (!next) return;
            setHistory([...history, next]);
            setUndone(undone.slice(0, -1));
            selectCorner(undefined);
          },
        }
      : undefined;
  function remove(i: number) {
    selectCorner(undefined);
    edit(points.filter((_, n) => i !== n));
  }
  function toggle() {
    setActive(!active);
    travel([]);
    begin();
    pick(0);
  }
  function selectRegion(i: number) {
    selectCorner(undefined);
    pick(i);
  }
  function add(point: Point, shift: boolean, canvas: HTMLDivElement) {
    if (!drawing || vertices.length >= 64) return;
    const i =
      drawing === "replace"
        ? insertionIndex(points, point, 10 / zoom)
        : points.length;
    const { x, y } = regionCorner(
      point,
      canvas.clientWidth,
      canvas.clientHeight,
      shift ? points.at(i - 1) : undefined,
    );
    if (points.some((p) => p.x === x && p.y === y)) return;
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
      editor={{
        selected: drawing === "new" ? undefined : index,
        select: drawing ? undefined : selectRegion,
      }}
    />
  );
  const handles = !preview && (
    <>
      {regions.map((r, i) => (
        <button
          key={i}
          className="fog-number"
          aria-label={`Region ${i + 1} · ${r.name}`}
          aria-pressed={drawing !== "new" && i === index}
          disabled={!!drawing}
          // eslint-disable-next-line no-restricted-syntax -- positioned on the map
          title={r.name}
          style={{
            ...numberPosition(r.polygon, zoom),
            transform: `translate(-50%,-50%) scale(${1 / zoom})`,
          }}
          onClick={(e) => {
            e.stopPropagation();
            selectRegion(i);
          }}
        >
          {i + 1}
        </button>
      ))}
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
    </>
  );
  const panel = (
    <div className="fog-tools">
      <div className="story-inspector-heading">
        <strong>
          {preview
            ? "Player preview"
            : drawing === "new"
              ? "New region"
              : region
                ? `Region ${index + 1}`
                : "Fog of war"}
        </strong>
        {!drawing && <button onClick={toggle}>Done</button>}
      </div>
      {preview ? (
        <>
          <small className="eyebrow">Current scene</small>
          <h3>{current.name}</h3>
          <p>
            Follow a route to preview the reveal. Item and fact requirements are
            ignored here.
          </p>
          {current.exits.map(
            (e, i) =>
              scene(e.to) && (
                <button key={i} onClick={() => travel([...path, e.to])}>
                  <RouteGlyph /> {e.label || scene(e.to)?.name}
                </button>
              ),
          )}
          {current.ending && <p>Adventure complete</p>}
          <button onClick={() => travel([draft.entry])}>Restart preview</button>
          <button onClick={() => travel([])}>Edit regions</button>
        </>
      ) : drawing ? (
        <>
          <p>
            {drawing === "new"
              ? "Click the map to outline the new region. Choose Finish region to name it."
              : "Editing the outline of " + region.name + "."}
          </p>
          <p>
            Drag a corner to move it or select it to delete it. Hold Shift while
            placing or dragging a corner to snap the edge from the previous
            corner to 45° increments.{" "}
            {drawing === "replace" ? "Click an edge to insert a corner." : ""}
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
            className="primary"
            disabled={vertices.length < 3 || !area}
            onClick={finish}
          >
            Finish region
          </button>
        </>
      ) : (
        <>
          {regions.length > 0 && (
            <button onClick={() => travel([draft.entry])}>
              Preview as player
            </button>
          )}
          {!regions.length && (
            <p>
              Choose New region above the map to draw an area. Everything
              outside revealed regions stays hidden.
            </p>
          )}
          {regions.length > 0 && (
            <SelectField
              label="Selected region"
              value={index}
              onChange={(e) => selectRegion(Number(e.target.value))}
            >
              {regions.map((r, i) => (
                <option key={i} value={i}>
                  {i + 1} · {r.name}
                </option>
              ))}
            </SelectField>
          )}
          {region && (
            <>
              <Field
                label="Region name"
                value={region.name}
                maxLength={60}
                onChange={(e) => update({ name: e.target.value })}
              />
              <p>
                {fog.visible[index]
                  ? "Bright · Visible at the start"
                  : "Dim · Hidden at the start"}
              </p>
              <SelectField
                label="Reveal"
                value={region.trigger}
                onChange={(e) =>
                  update({ trigger: e.target.value as Region["trigger"] })
                }
              >
                <option value="start">Visible from the start</option>
                <option value="enter">On entering a scene</option>
                <option value="complete">On completing a scene</option>
                <option value="manual">GM only</option>
              </SelectField>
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
                className="danger"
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
  return {
    active,
    toggle,
    add,
    layer,
    handles,
    panel,
    history: outline,
    drawing,
    preview,
    index,
    newRegion: () => begin("new"),
  };
}
