/**
 * The plate — one drawing behind every image of the site: the four strata as the construction of a single
 * regular tetrahedron (Δ³), one vertex at a time. Δ⁰ ⊂ Δ¹ ⊂ Δ² ⊂ Δ³: each stratum adds a vertex and joins it to
 * every vertex before it (the cone over the previous simplex, the standard construction of the k-simplex), so a
 * later stratum contains the earlier ones and the finished solid holds the question it started from. Every element
 * keeps the stratum in which it was born — an edge that of its newer vertex, a face that of its newest — so the
 * solid carries the history of its construction; what a stratum has not built yet is a construction line (a
 * ghost), and the four frames of the home page and every share card are views of the same object.
 *
 * The first three vertices lie on the ground plane and the fourth stands above their centroid: up to the formal
 * stratum everything is a plan, and value is the first to rise from it — "from the question without extension to
 * the solid artefact".
 *
 * Projection: orthographic, from above the ground plane (an axonometric view, ISO 5456-3), the convention of
 * technical illustration — parallel edges stay parallel and no vanishing point distorts the figure. Visibility:
 * only the finished solid occludes; for a convex polyhedron an edge or a vertex is visible iff it bounds a face
 * turned to the viewer (back-face test on the outward normals). Faces are shaded by Lambert's cosine law against
 * a light from the upper left, the drafting convention. Pure: numbers in, path data out.
 */
import { absurd } from '../algebra/match.ts';
import { STRATA, type SimplexDimension, type Stratum } from '../domain/strata.ts';

/** Where the eye is: turned about the vertical axis, raised above the ground plane (radians). */
export interface View {
  /** 0 puts the first vertex (philosophy) nearest the viewer, the other two behind it. */
  readonly azimuth: number;
  /** Angle of the line of sight below the horizontal: 0 is level, π/2 straight down. */
  readonly elevation: number;
}

/** Where the drawing goes, in output units. */
export interface Frame {
  /** The projection of the solid's centroid. */
  readonly cx: number;
  readonly cy: number;
  /** Length of an edge of the tetrahedron. */
  readonly edge: number;
  /** Decimals of the coordinates written (default 2). */
  readonly decimals?: number;
}

export type PathRole = 'ghost-edge' | 'face' | 'hidden-edge' | 'edge';
export type DotRole = 'ghost-vertex' | 'hidden-vertex' | 'vertex';

/** A line or a face of the drawing. `stratum` is where it was born; null for what is not built yet. */
export interface PathMark {
  readonly kind: 'path';
  readonly role: PathRole;
  readonly stratum: Stratum | null;
  /** Faces only (0 elsewhere): 0 lit, 1 half-lit, 2 in shade. */
  readonly shade: 0 | 1 | 2;
  readonly d: string;
}

/** A vertex of the drawing, at (x, y) in output units. */
export interface DotMark {
  readonly kind: 'dot';
  readonly role: DotRole;
  readonly stratum: Stratum | null;
  readonly x: number;
  readonly y: number;
}

export type Mark = PathMark | DotMark;

type V3 = readonly [x: number, y: number, z: number];

/** Circumradius of the base and height of the regular tetrahedron of unit edge. */
const R = 1 / Math.sqrt(3);
const H = Math.sqrt(2 / 3);

/**
 * Vertex i is born in STRATA[i]. The base is centred on the vertical axis, the solid's centroid at the origin:
 * the base at y = −H/4, the apex at 3H/4. v0 in front (+z, towards the viewer at azimuth 0), v1 behind on the
 * left, v2 behind on the right, so the edge hidden by the finished solid is v1v2 (formal) and never the edge
 * of theory.
 */
const VERTICES: readonly V3[] = [
  ...[0, 1, 2].map((i): V3 => {
    const phi = Math.PI / 2 + (2 * Math.PI * i) / 3;
    return [R * Math.cos(phi), -H / 4, R * Math.sin(phi)];
  }),
  [0, (3 * H) / 4, 0],
];

/** The six edges and four faces, each as vertex indices in increasing order: its birth is its last index. */
const EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 2],
  [1, 2],
  [0, 3],
  [1, 3],
  [2, 3],
];
const FACES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [0, 1, 3],
  [0, 2, 3],
  [1, 2, 3],
];

/** Light for the shading, in view space (y up, z towards the viewer): from the upper left, in front. */
const LIGHT: V3 = ((): V3 => {
  const l: V3 = [-0.55, 0.75, 0.45];
  const n = Math.hypot(...l);
  return [l[0] / n, l[1] / n, l[2] / n];
})();

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A point of the solid in view space: turned by the azimuth, then tilted so the eye looks down by the elevation. */
const toView = (p: V3, view: View): V3 => {
  const ca = Math.cos(view.azimuth);
  const sa = Math.sin(view.azimuth);
  const x = p[0] * ca - p[2] * sa;
  const z = p[0] * sa + p[2] * ca;
  const ce = Math.cos(view.elevation);
  const se = Math.sin(view.elevation);
  return [x, p[1] * ce - z * se, p[1] * se + z * ce];
};

/** The stratum in which the element with these vertex indices was born: that of its newest vertex. */
const bornIn = (indices: readonly number[]): Stratum => STRATA[Math.max(...indices)] ?? 'value';

const fixed = (n: number, decimals: number): string => {
  const s = String(Number(n.toFixed(decimals)));
  return s === '-0' ? '0' : s;
};

/** Screen coordinates (y down) of every vertex for a view and a frame. */
export const project = (view: View, frame: Frame): readonly (readonly [x: number, y: number])[] =>
  VERTICES.map((p) => {
    const v = toView(p, view);
    return [frame.cx + frame.edge * v[0], frame.cy - frame.edge * v[1]] as const;
  });

/** The extent of the projected solid around its centroid, in edges: [left, top, right, bottom]. */
export const extent = (view: View): readonly [number, number, number, number] => {
  const ps = project(view, { cx: 0, cy: 0, edge: 1 });
  const xs = ps.map((p) => p[0]);
  const ys = ps.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/**
 * The drawing of Δᵏ — the simplex built up to the stratum of dimension k — inside the ghost of the whole solid, in
 * painting order: construction lines, faces (back to front), hidden edges, edges (back to front), vertices (back
 * to front). Total for every view: degenerate views only make marks coincide.
 */
export const plate = (k: SimplexDimension, view: View, frame: Frame): readonly Mark[] => {
  const decimals = frame.decimals ?? 2;
  const viewed = VERTICES.map((p) => toView(p, view));
  const screen = project(view, frame);
  const xy = (i: number): string => {
    const p = screen[i] ?? [0, 0];
    return `${fixed(p[0], decimals)} ${fixed(p[1], decimals)}`;
  };
  const depth = (indices: readonly number[]): number =>
    indices.reduce((sum, i) => sum + (viewed[i]?.[2] ?? 0), 0) / indices.length;
  const built = (indices: readonly number[]): boolean => indices.every((i) => i <= k);

  // Only the finished solid has faces that hide; a face is turned to the viewer when its outward normal is.
  const facing = FACES.map((f) => {
    const [a, b, c] = f.map((i) => viewed[i] ?? ([0, 0, 0] as V3)) as [V3, V3, V3];
    const raw = cross(sub(b, a), sub(c, a));
    const centroid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const outward = dot(raw, centroid) >= 0 ? raw : ([-raw[0], -raw[1], -raw[2]] as V3);
    const length = Math.hypot(...outward) || 1;
    const normal: V3 = [outward[0] / length, outward[1] / length, outward[2] / length];
    return { face: f, normal, front: normal[2] > 0 };
  });
  const solid = k === 3;
  const visible = (indices: readonly number[]): boolean =>
    !solid || facing.some((f) => f.front && indices.every((i) => f.face.includes(i)));
  const shadeOf = (normal: V3): 0 | 1 | 2 => {
    const lambert = dot(normal, LIGHT);
    return lambert > 0.6 ? 0 : lambert > 0.2 ? 1 : 2;
  };
  const byDepth = <T extends { readonly z: number }>(items: readonly T[]): readonly T[] =>
    [...items].sort((p, q) => p.z - q.z);

  const marks: Mark[] = [];
  for (const e of EDGES) {
    if (built(e)) continue;
    marks.push({ kind: 'path', role: 'ghost-edge', stratum: null, shade: 0, d: `M${xy(e[0])}L${xy(e[1])}` });
  }
  for (let i = k + 1; i < VERTICES.length; i += 1) {
    const p = screen[i] ?? [0, 0];
    marks.push({ kind: 'dot', role: 'ghost-vertex', stratum: null, x: p[0], y: p[1] });
  }
  // The faces: below the solid only the triangle of the formal stratum, lying on the ground and lit from above.
  const faces =
    k < 2
      ? []
      : solid
        ? facing.filter((f) => f.front).map((f) => ({ face: f.face, shade: shadeOf(f.normal), z: depth(f.face) }))
        : [{ face: FACES[0] ?? [0, 1, 2], shade: 0 as const, z: depth([0, 1, 2]) }];
  for (const f of byDepth(faces)) {
    marks.push({
      kind: 'path',
      role: 'face',
      stratum: bornIn(f.face),
      shade: f.shade,
      d: `M${xy(f.face[0])}L${xy(f.face[1])}L${xy(f.face[2])}Z`,
    });
  }
  const edges = byDepth(EDGES.filter(built).map((e) => ({ e, z: depth(e), seen: visible(e) })));
  for (const pass of [false, true]) {
    for (const { e, seen } of edges) {
      if (seen !== pass) continue;
      marks.push({
        kind: 'path',
        role: seen ? 'edge' : 'hidden-edge',
        stratum: bornIn(e),
        shade: 0,
        d: `M${xy(e[0])}L${xy(e[1])}`,
      });
    }
  }
  const vertices = byDepth(
    Array.from({ length: k + 1 }, (_, i) => ({ i, z: viewed[i]?.[2] ?? 0, seen: visible([i]) })),
  );
  for (const { i, seen } of vertices) {
    const p = screen[i] ?? [0, 0];
    marks.push({ kind: 'dot', role: seen ? 'vertex' : 'hidden-vertex', stratum: bornIn([i]), x: p[0], y: p[1] });
  }
  return marks;
};

/** The class list of a mark in the site's CSS (src/styles/components/plate.css). */
export const markClass = (mark: Mark): string => {
  switch (mark.role) {
    case 'ghost-edge':
    case 'ghost-vertex':
      return `plate__ghost plate__${mark.kind}`;
    case 'face':
      return `plate__face plate__face--${String(mark.shade)}`;
    case 'hidden-edge':
      return 'plate__edge plate__edge--hidden';
    case 'edge':
      return 'plate__edge';
    case 'hidden-vertex':
      return 'plate__vertex plate__vertex--hidden';
    case 'vertex':
      return 'plate__vertex';
    default:
      return absurd(mark);
  }
};

/** Range of the views a seed can give: enough turn to tell works apart, never so much that two vertices meet. */
export const AZIMUTH_RANGE = [(-32 * Math.PI) / 180, (32 * Math.PI) / 180] as const;
export const ELEVATION_RANGE = [(16 * Math.PI) / 180, (28 * Math.PI) / 180] as const;

/** FNV-1a over the UTF-16 code units (G. Fowler, L. C. Noll, K.-P. Vo): a stable 32-bit hash of a seed. */
export const hashSeed = (seed: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

/** The view of a work: the same slug always gives the same turn of the solid, each work its own. */
export const viewOf = (seed: string): View => {
  const h = hashSeed(seed);
  const u = (h & 0xffff) / 0xffff;
  const w = (h >>> 16) / 0xffff;
  return {
    azimuth: AZIMUTH_RANGE[0] + u * (AZIMUTH_RANGE[1] - AZIMUTH_RANGE[0]),
    elevation: ELEVATION_RANGE[0] + w * (ELEVATION_RANGE[1] - ELEVATION_RANGE[0]),
  };
};

/**
 * The four frames of the bridge on the home page: the same solid seen from a turntable, a quarter of the swing
 * further at each step, so the sequence reads as one object turning while it is built (chronophotography).
 */
export const BRIDGE_ELEVATION = (22 * Math.PI) / 180;
export const BRIDGE_STEP = (16 * Math.PI) / 180;
export const bridgeView = (index: number, turn = 0): View => ({
  azimuth: (index - 1.5) * BRIDGE_STEP + turn,
  elevation: BRIDGE_ELEVATION,
});

/** The bridge on the home page: one picture, four frames side by side, each above its step of the bridge. */
export const BRIDGE_VIEWBOX = { width: 1000, height: 250 } as const;
export const bridgeFrame = (index: number): Frame => ({ cx: 125 + 250 * index, cy: 132, edge: 176, decimals: 1 });
/**
 * How far the solid turns while the bridge crosses the screen (radians): enough for the eye to recover depth from
 * the motion of the projection (the kinetic depth effect, Wallach and O'Connell, 1953) — the three plans turn flat
 * on the ground and only the last frame turns as a solid — and too little for a vertex to pass behind another.
 */
export const BRIDGE_SWING = (36 * Math.PI) / 180;
export const bridgeTurn = (progress: number): number =>
  (Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0.5)) - 0.5) * BRIDGE_SWING;
