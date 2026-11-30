/**
 * The plate of the bridge (src/core/chrome/plate.ts): the tetrahedron of the strata built one vertex at a time.
 */
import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import {
  AZIMUTH_RANGE,
  BRIDGE_SWING,
  ELEVATION_RANGE,
  bridgeFrame,
  bridgeTurn,
  bridgeView,
  extent,
  markClass,
  plate,
  viewOf,
  type Mark,
  type View,
} from '../../../src/core/chrome/plate.ts';
import { STRATA } from '../../../src/core/domain/strata.ts';

const FRAME = { cx: 0, cy: 0, edge: 1, decimals: 6 } as const;
const dimension = fc.constantFrom(0 as const, 1 as const, 2 as const, 3 as const);
/** Every view a seed can give, and every view the bridge turns through. */
const seeded = fc.record({
  azimuth: fc.double({ min: AZIMUTH_RANGE[0], max: AZIMUTH_RANGE[1], noNaN: true }),
  elevation: fc.double({ min: ELEVATION_RANGE[0], max: ELEVATION_RANGE[1], noNaN: true }),
});
const turned = fc
  .tuple(fc.integer({ min: 0, max: 3 }), fc.double({ min: 0, max: 1, noNaN: true }))
  .map(([i, p]): View => bridgeView(i, bridgeTurn(p)));
const anyView = fc.oneof(seeded, turned);

const count = (marks: readonly Mark[], role: Mark['role']): number => marks.filter((m) => m.role === role).length;
const choose2 = (n: number): number => (n * (n - 1)) / 2;

describe('the plate', () => {
  test.prop([dimension, anyView])('builds k + 1 vertices and the edges among them; the rest is ghost', (k, view) => {
    const marks = plate(k, view, FRAME);
    expect(count(marks, 'vertex') + count(marks, 'hidden-vertex')).toBe(k + 1);
    expect(count(marks, 'ghost-vertex')).toBe(3 - k);
    expect(count(marks, 'edge') + count(marks, 'hidden-edge')).toBe(choose2(k + 1));
    expect(count(marks, 'ghost-edge')).toBe(6 - choose2(k + 1));
  });

  test.prop([dimension, anyView])('every element keeps the stratum it was born in', (k, view) => {
    const marks = plate(k, view, FRAME);
    // Vertex j joins the j vertices before it: j edges born in STRATA[j].
    const edges = marks.filter((m) => m.role === 'edge' || m.role === 'hidden-edge').map((m) => m.stratum);
    for (let j = 1; j <= 3; j += 1) {
      expect(edges.filter((s) => s === STRATA[j]).length).toBe(j <= k ? j : 0);
    }
    const vertices = marks.filter((m) => m.role === 'vertex' || m.role === 'hidden-vertex').map((m) => m.stratum);
    expect([...vertices].sort()).toEqual([...STRATA.slice(0, k + 1)].sort());
    for (const m of marks) expect(m.stratum === null).toBe(m.role.startsWith('ghost'));
  });

  test.prop([anyView])('below the solid nothing hides; the triangle lies lit on the ground', (view) => {
    for (const k of [0, 1, 2] as const) {
      const marks = plate(k, view, FRAME);
      expect(count(marks, 'hidden-edge') + count(marks, 'hidden-vertex')).toBe(0);
      const faces = marks.filter((m) => m.role === 'face');
      expect(faces).toHaveLength(k === 2 ? 1 : 0);
      for (const f of faces) expect(f).toMatchObject({ stratum: 'formal', shade: 0 });
    }
  });

  test.prop([seeded])('the solid seen from a seed: one edge hidden, at least one face towards the eye', (view) => {
    const marks = plate(3, view, FRAME);
    expect(count(marks, 'hidden-edge')).toBe(1);
    expect(count(marks, 'face')).toBeGreaterThanOrEqual(1);
    expect(count(marks, 'face')).toBeLessThanOrEqual(3);
    // The hidden edge is behind the solid: never the edge of theory, which the front vertex holds up.
    expect(marks.find((m) => m.role === 'hidden-edge')?.stratum).not.toBe('theory');
  });

  test.prop([dimension, anyView])(
    'is painted back to front: ghosts, faces, hidden lines, edges, vertices',
    (k, view) => {
      const rank: Record<Mark['role'], number> = {
        'ghost-edge': 0,
        'ghost-vertex': 1,
        face: 2,
        'hidden-edge': 3,
        edge: 4,
        'hidden-vertex': 5,
        vertex: 5,
      };
      const ranks = plate(k, view, FRAME).map((m) => rank[m.role]);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    },
  );

  test.prop([anyView])('no two vertices meet: a quarter of an edge apart at least', (view) => {
    const dots = plate(3, view, FRAME).filter((m) => m.kind === 'dot');
    for (const a of dots) {
      for (const b of dots) {
        if (a !== b && a.kind === 'dot' && b.kind === 'dot') {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.25);
        }
      }
    }
  });

  test.prop([dimension, anyView])('writes only finite coordinates, inside the extent of the solid', (k, view) => {
    const [left, top, right, bottom] = extent(view);
    for (const m of plate(k, view, FRAME)) {
      if (m.kind === 'dot') {
        expect(m.x).toBeGreaterThanOrEqual(left - 1e-9);
        expect(m.x).toBeLessThanOrEqual(right + 1e-9);
        expect(m.y).toBeGreaterThanOrEqual(top - 1e-9);
        expect(m.y).toBeLessThanOrEqual(bottom + 1e-9);
      } else {
        expect(m.d).not.toMatch(/NaN|Infinity/);
      }
      expect(markClass(m)).toMatch(/^plate__/);
    }
  });

  it('stands every frame of the bridge at one height (the apex is on the axis), each above its step', () => {
    const apexes = [0, 1, 2, 3].map((i) => {
      const f = bridgeFrame(i);
      return f.cy + f.edge * extent(bridgeView(i))[1];
    });
    expect(new Set(apexes.map((y) => y.toFixed(6))).size).toBe(1);
    expect([0, 1, 2, 3].map((i) => bridgeFrame(i).cx)).toEqual([125, 375, 625, 875]);
  });
});

describe('views', () => {
  test.prop([fc.string({ maxLength: 60 })])('a seed always gives the same view, inside the ranges', (seed) => {
    const view = viewOf(seed);
    expect(viewOf(seed)).toEqual(view);
    expect(view.azimuth).toBeGreaterThanOrEqual(AZIMUTH_RANGE[0]);
    expect(view.azimuth).toBeLessThanOrEqual(AZIMUTH_RANGE[1]);
    expect(view.elevation).toBeGreaterThanOrEqual(ELEVATION_RANGE[0]);
    expect(view.elevation).toBeLessThanOrEqual(ELEVATION_RANGE[1]);
  });

  it('gives the works their own views', () => {
    const seeds = ['a-segunda-flag', 'amostrar-e-decidir', 'escolher-custa-bits', 'o-registro-nao-e-a-coisa'];
    expect(new Set(seeds.map((s) => viewOf(s).azimuth.toFixed(4))).size).toBe(seeds.length);
  });

  test.prop([fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })])(
    'the bridge turns with the page, by at most half the swing either way, and rests at the centre',
    (p, q) => {
      expect(Math.abs(bridgeTurn(p))).toBeLessThanOrEqual(BRIDGE_SWING / 2 + 1e-12);
      if (p <= q) expect(bridgeTurn(p)).toBeLessThanOrEqual(bridgeTurn(q));
      expect(bridgeTurn(0.5)).toBe(0);
      expect(bridgeTurn(Number.NaN)).toBe(0);
    },
  );
});
