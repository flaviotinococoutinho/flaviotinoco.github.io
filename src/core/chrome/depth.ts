/**
 * Scroll progress of an element across the viewport — pure geometry for the scroll-linked turn of the bridge
 * (<ft-bridge-plate>, src/core/chrome/plate.ts bridgeTurn).
 *
 * The progress is that of a CSS `view()` timeline with `animation-range: cover` (CSS Scroll-driven Animations
 * Level 1, §3.2/§4): 0 when the subject's start edge meets the end of the viewport, 1 when its end edge leaves the
 * start of the viewport, ½ when the subject is centred.
 */

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * `view()` progress over the `cover` range, along the block axis.
 *
 * @param top      distance from the viewport's top edge to the subject's top edge (px; negative when scrolled past)
 * @param height   subject height (px, ≥ 0)
 * @param viewport viewport height (px, > 0)
 * @returns progress in [0, 1]; ½ when the subject is centred in the viewport.
 *          Degenerate input (non-finite or empty range) yields the resting value ½.
 */
export const viewProgress = (top: number, height: number, viewport: number): number => {
  const range = viewport + Math.max(0, height);
  if (!Number.isFinite(top) || !Number.isFinite(range) || range <= 0) return 0.5;
  return clamp01((viewport - top) / range);
};
