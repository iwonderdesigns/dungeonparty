import type { RollEvent } from "../contracts/game";

type Point = [number, number, number];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c]: Point, [x, y, z]: Point): Point => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const sub = (a: Point, b: Point): Point => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const unit = (a: Point) => a.map((n) => n / Math.hypot(...a)) as Point;
const center = (points: Point[]) =>
  points.reduce<Point>(
    (a, p) => [
      a[0] + p[0] / points.length,
      a[1] + p[1] / points.length,
      a[2] + p[2] / points.length,
    ],
    [0, 0, 0],
  );

// Each supporting plane of the convex hull is one solid face. Merge coplanar
// triangles so the cube and dodecahedron have no internal seams.
function hull(points: Point[]) {
  const faces: Point[][] = [];
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      for (let k = j + 1; k < points.length; k++) {
        const a = points[i],
          n = cross(sub(points[j], a), sub(points[k], a));
        const distances = points.map((p) => dot(n, sub(p, a)));
        if (Math.min(...distances) < -1e-6 && Math.max(...distances) > 1e-6)
          continue;
        const face = points.filter(
          (_, index) => Math.abs(distances[index]) < 1e-6,
        );
        if (face[0] !== a || face[1] !== points[j] || face[2] !== points[k])
          continue;
        const mid = center(face),
          u = sub(a, mid),
          v = cross(unit(mid), u);
        const angle = (p: Point) =>
          Math.atan2(dot(sub(p, mid), v), dot(sub(p, mid), u));
        faces.push(face.sort((a, b) => angle(a) - angle(b)));
      }
  return faces;
}
function solid(sides: number) {
  const points: Point[] = [];
  const phi = (1 + Math.sqrt(5)) / 2;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      if (sides === 4) points.push([a, b, a * b]);
      if (sides === 6) points.push([a, b, 1], [a, b, -1]);
      if (sides === 8 && b === 1) points.push([a, 0, 0], [0, a, 0], [0, 0, a]);
      if (sides === 20 || sides === 12)
        points.push([0, a, b * phi], [a, b * phi, 0], [b * phi, 0, a]);
    }
  if (sides === 12) return hull(hull(points).map((f) => unit(center(f))));
  if (points.length) return hull(points.map(unit));
  if (sides === 10) {
    const h = 1.22;
    const z = h * Math.tan(Math.PI / 10) ** 2;
    points.push([0, 0, h], [0, 0, -h]);
    for (let i = 0; i < 10; i++)
      points.push([
        Math.cos((i * Math.PI) / 5),
        Math.sin((i * Math.PI) / 5),
        i % 2 ? -z : z,
      ]);
    return hull(points);
  }
  // Unusual damage dice use a numbered barrel (a coin for d2).
  const n = sides === 2 ? 16 : sides;
  const ring = (z: number) =>
    Array.from({ length: n }, (_, i): Point => [
      Math.cos((i * 2 * Math.PI) / n),
      Math.sin((i * 2 * Math.PI) / n),
      z,
    ]);
  const top = ring(sides === 2 ? 0.14 : 0.7),
    bottom = ring(-top[0][2]);
  const walls = top.map((p, i) => [
    p,
    bottom[i],
    bottom[(i + 1) % n],
    top[(i + 1) % n],
  ]);
  return sides === 2 ? [top, bottom, ...walls] : [...walls, top, bottom];
}

const digits = [
  "75557",
  "26227",
  "71747",
  "71717",
  "55711",
  "74717",
  "74757",
  "71111",
  "75757",
  "75717",
];
function number(ctx: CanvasRenderingContext2D, value: number) {
  const text = String(value);
  for (let i = 0; i < text.length; i++)
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 3; x++) {
        if (Number(digits[Number(text[i])][y]) & (4 >> x))
          ctx.fillRect(i * 4 + x - text.length * 2 + 0.5, y - 2.5, 1, 1);
      }
}

type Die = RollEvent["dice"][number];
function outward(face: Point[]) {
  const n = unit(cross(sub(face[1], face[0]), sub(face[2], face[0])));
  return dot(n, face[0]) > 0 ? n : sub([0, 0, 0], n);
}

// Orient the requested face toward the viewer before applying the tumble.
// Opposite faces on conventional dice add up to sides + 1.
export function mesh({ sides, value }: Die) {
  const faces = solid(sides);
  if ([6, 8, 10, 12, 20].includes(sides)) {
    for (let i = 0; i < sides / 2; i++) {
      const n = outward(faces[i]);
      const opposite = faces.findIndex(
        (face) => dot(n, outward(face)) < -0.99999,
      );
      const end = sides - 1 - i;
      [faces[end], faces[opposite]] = [faces[opposite], faces[end]];
    }
  }
  const up = outward(faces[value - 1]);
  const right = unit(sub(faces[value - 1][1], faces[value - 1][0]));
  const down = cross(up, right);
  return faces.map((face, i) => {
    const vertices = face.map((p): Point => [
      dot(p, right),
      dot(p, down),
      dot(p, up),
    ]);
    const mid = center(vertices);
    const u = unit(sub(vertices[1], vertices[0]));
    const normal = outward(vertices);
    const v = cross(normal, u);
    const radius = Math.min(
      ...vertices.map((p, j) =>
        Math.hypot(
          ...cross(
            unit(sub(vertices[(j + 1) % vertices.length], p)),
            sub(mid, p),
          ),
        ),
      ),
    );
    return {
      vertices,
      mid,
      u,
      v,
      radius,
      normal,
      label: i < sides ? i + 1 : 0,
    };
  });
}

export function dicePainter(canvas: HTMLCanvasElement, roll: RollEvent) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const style = getComputedStyle(canvas);
  const color = (name: string) => style.getPropertyValue("--" + name).trim();
  const [ink, shadow, edge, gold, mint, plum] = [
    "ink",
    "shadow",
    "panel-edge",
    "gold",
    "mint",
    "button-border",
  ].map(color);
  const shapes = roll.dice.map(mesh);
  const count = shapes.length,
    cols = count <= 3 ? count : Math.ceil(count / Math.ceil(count / 4));
  const rows = Math.ceil(count / cols);
  const width = canvas.width,
    height = (canvas.height = rows * (count > 3 ? 84 : 128));
  const size = Math.min((width / cols) * 0.39, (height / rows) * 0.35);
  const seed = Number(roll.seq.slice(-6)) + roll.dice[0].value;
  return (time: number) => {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = edge;
    for (let y = 8; y < height; y += 12)
      for (let x = 8; x < width; x += 12) ctx.fillRect(x, y, 1, 1);
    shapes.forEach((faces, i) => {
      const t = Math.min(
        1,
        Math.max(0, (time - 0.025 * i) / (1 - 0.025 * count)),
      );
      const remaining = (1 - t) ** 2;
      const direction = seed % 2 ? 1 : -1;
      const row = Math.floor(i / cols);
      const x =
        width / 2 +
        (((i % cols) - (Math.min(cols, count - row * cols) - 1) / 2) * width) /
          cols -
        direction * width * 0.69 * remaining;
      const floor = ((row + 0.59) * height) / rows;
      // Shorter flights after each impact, with a small final rock onto the face.
      const bounce =
        t < 0.48 ? t / 0.48 : t < 0.76 ? (t - 0.48) / 0.28 : (t - 0.76) / 0.24;
      const lift =
        4 * bounce * (1 - bounce) * (t < 0.48 ? 0.52 : t < 0.76 ? 0.19 : 0.06);
      const y = floor - size * (lift + 0.1);
      const spin = -direction * remaining * (13 + ((seed + i) % 6));
      const tilt =
        remaining * (7 + (i % 4)) +
        0.13 +
        Math.sin(6 * Math.PI * t) * (1 - t) * 0.65;
      const a = Math.cos(spin),
        b = Math.sin(spin),
        c = Math.cos(tilt),
        d = Math.sin(tilt);
      const rotate = ([u, v, w]: Point): Point => [
        a * u + b * w,
        c * v - d * (a * w - b * u),
        d * v + c * (a * w - b * u),
      ];
      ctx.save();
      ctx.translate(x, floor + size * 0.49);
      ctx.fillStyle = shadow;
      ctx.globalAlpha = 0.92 - lift * 0.55;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        size * (0.88 - lift * 0.32),
        size * 0.32,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      for (const face of faces) {
        const n = rotate(face.normal);
        if (n[2] <= 0) continue;
        const light = dot(n, [-0.45, -0.56, 0.7]);
        ctx.beginPath();
        for (const p of face.vertices) {
          const [x, y] = rotate(p);
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        const top = n[2] > 0.97;
        ctx.fillStyle = top ? ink : [mint, gold, plum][i % 3];
        ctx.fill();
        ctx.fillStyle = shadow;
        ctx.globalAlpha = top
          ? 0
          : light > 0.75
            ? 0.06
            : light > 0.46
              ? 0.25
              : light > 0.1
                ? 0.48
                : 0.73;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = shadow;
        ctx.lineWidth = 1.6 / size;
        ctx.stroke();
        if (!face.label || n[2] < 0.36) continue;
        const [mx, my] = rotate(face.mid),
          u = rotate(face.u),
          v = rotate(face.v);
        ctx.save();
        ctx.transform(u[0], u[1], v[0], v[1], mx, my);
        const scale =
          face.radius * (face.label >= 10 ? 0.23 : 0.31) * (top ? 1 : 0.83);
        ctx.scale(scale, scale);
        ctx.fillStyle = light > 0.46 ? shadow : ink;
        ctx.globalAlpha = top ? 1 : 0.66;
        number(ctx, face.label);
        ctx.restore();
      }
      ctx.restore();
    });
  };
}
