/**
 * OKLCH ↔ sRGB, for renderers that do not read `oklch()` (the share cards: satori and resvg) and for colours
 * derived from the tokens at run time (the reading room's cloth, clothOf).
 *
 * OKLab is Björn Ottosson's perceptual space ("A perceptual color space for image processing", 2020):
 * OKLCH → OKLab (polar to Cartesian), OKLab → LMS′ (M₂⁻¹), cube, LMS → linear sRGB (M₁⁻¹), then the sRGB
 * transfer function (IEC 61966-2-1); the inverse runs the same steps back. The palette guardrail
 * (scripts/verify-palette.ts) keeps every token inside the sRGB gamut; a derived colour is brought into it by
 * toGamut, so the final clamp only absorbs rounding.
 */
import type { Oklch } from './tokens.ts';

/** sRGB-encoded components in [0, 1]. */
export type Srgb = readonly [r: number, g: number, b: number];

type Row = readonly [number, number, number];
type Matrix = readonly [Row, Row, Row];

const apply = (m: Matrix, [x, y, z]: Row): Row => [
  m[0][0] * x + m[0][1] * y + m[0][2] * z,
  m[1][0] * x + m[1][1] * y + m[1][2] * z,
  m[2][0] * x + m[2][1] * y + m[2][2] * z,
];

/** The inverse of a 3 × 3 matrix: its adjugate over its determinant (both are invertible here). */
const inverse = ([[a, b, c], [d, e, f], [g, h, i]]: Matrix): Matrix => {
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det],
  ];
};

/** Linear sRGB → LMS (M₁) and LMS′ → OKLab (M₂), as Ottosson published them. */
const M1: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const M2: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];

/**
 * Their inverses, computed rather than copied: the published ones are rounded to ten digits, and a round trip
 * through them drifts by about 10⁻⁷ in linear light, which the linear segment of the sRGB encoding multiplies
 * by 12.92 (10⁻⁶ in a component). Computed, the two directions are inverse to floating-point rounding.
 */
const M1_INV = inverse(M1);
const M2_INV = inverse(M2);

/** Linear sRGB component in [0, 1] → its sRGB-encoded value (IEC 61966-2-1). */
const encode = (x: number): number => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** sRGB-encoded component in [0, 1] → linear light (IEC 61966-2-1). */
const decode = (x: number): number => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);

const clamp01 = (x: number): number => (Number.isNaN(x) ? 0 : Math.min(1, Math.max(0, x)));

/** Linear sRGB of an OKLCH colour, unclamped: a component outside [0, 1] means outside the gamut. */
const linearOf = ([l, c, h]: Oklch): Srgb => {
  const rad = (h * Math.PI) / 180;
  const [l_, m_, s_] = apply(M2_INV, [l, c * Math.cos(rad), c * Math.sin(rad)]);
  return apply(M1_INV, [l_ ** 3, m_ ** 3, s_ ** 3]);
};

/** sRGB components in [0, 1] of an OKLCH colour (L in [0, 1], C ≥ 0, h in degrees). */
export const oklchToSrgb = (color: Oklch): Srgb => {
  const [r, g, b] = linearOf(color);
  return [clamp01(encode(r)), clamp01(encode(g)), clamp01(encode(b))];
};

/** OKLCH of an sRGB colour (components in [0, 1]), hue in [0, 360): the inverse of oklchToSrgb in the gamut. */
export const srgbToOklch = ([r, g, b]: Srgb): Oklch => {
  const [l, m, s] = apply(M1, [decode(r), decode(g), decode(b)]);
  const [lightness, a, bb] = apply(M2, [Math.cbrt(l), Math.cbrt(m), Math.cbrt(s)]);
  const hue = (Math.atan2(bb, a) * 180) / Math.PI;
  return [lightness, Math.hypot(a, bb), hue < 0 ? hue + 360 : hue];
};

/** Whether an OKLCH colour is inside the sRGB gamut, to `tolerance` in linear light. */
export const inSrgb = (color: Oklch, tolerance = 1e-6): boolean =>
  linearOf(color).every((x) => x >= -tolerance && x <= 1 + tolerance);

/**
 * The colour if it is inside the sRGB gamut; otherwise the colour of the same lightness and hue with the most
 * chroma that is, found by bisection on the chroma (CSS Color 4, §13.2, "binary search gamut mapping", without
 * its ΔE shortcut, so the result is always inside). A lightness outside [0, 1] is clamped first: there only black
 * and white are left.
 *
 * The bisection keeps its colour inside with no tolerance, so oklchToSrgb has nothing left to clamp. Near black
 * that matters: the lightness is a cube root of linear light (dL/dY = 1/(3L²), 133 at L = 0.05), and a clamp of
 * the 10⁻⁶ that inSrgb tolerates would move the lightness of the colour shown by 10⁻⁴.
 */
export const toGamut = ([l, c, h]: Oklch): Oklch => {
  const lightness = clamp01(l);
  if (inSrgb([lightness, c, h])) return [lightness, c, h];
  let low = 0;
  let high = c;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (inSrgb([lightness, mid, h], 0)) low = mid;
    else high = mid;
  }
  return [lightness, low, h];
};

/** `#rrggbb` of an OKLCH colour. */
export const hexOf = (color: Oklch): string =>
  `#${oklchToSrgb(color)
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
