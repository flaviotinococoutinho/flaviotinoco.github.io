/**
 * What an essay leads to — the block that ends it, computed at build time from the corpus (pure).
 *
 * The end of an essay is the moment of highest intent to keep reading, and a list of every work of the next
 * stratum spends it: eleven cards of equal weight after a theory essay. Decision time grows with the number of
 * equally likely alternatives (Hick, 1952; Hyman, 1953: T = a + b·log2(n + 1)), and a large undifferentiated
 * set lowers the chance of choosing at all (Iyengar & Lepper, 2000; the effect is moderated by how
 * differentiated the options are, Scheibehenne, Greifeneder & Todd, 2010). So the block differentiates:
 *
 *  - the next reading on the bridge: among the works of the stratum the essay leads to (bridgeTarget), the
 *    essays first — the argument continues in an essay; a lab is its instrument — the one closest to this essay
 *    by `score` (in the site, the best-match average of Lin similarity between concept sets), ties by earlier
 *    publication, then key. Every essay that leads somewhere gets one, even without shared concepts: the bridge
 *    is the author's declared order;
 *  - related works: the closest other works by the same score, any stratum and form, never the essay itself
 *    nor the next reading, only positive scores — each with its reason, shown by the view;
 *  - the path: the essays in bridge order (philosophy → value), then oldest first, then key — the order a
 *    reader who wants all of them follows; the essay's position ("3 of 8") and its neighbours. Labs are not on
 *    the path: each belongs to the essays that use it.
 *
 * Every ordering is total (score, then date, then key), so the block is a function of the corpus, not of the
 * order the content layer happens to return it in.
 */
import { compareStrata, type Stratum } from '../domain/strata.ts';

/** A work as the continuation sees it. */
export interface Continuable {
  /** Unique among the works of one locale (form and translation key). */
  readonly key: string;
  readonly kind: 'essay' | 'lab';
  readonly stratum: Stratum;
  readonly published: Date;
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const oldestFirst = (a: Continuable, b: Continuable): number =>
  a.published.valueOf() - b.published.valueOf() || byCodeUnit(a.key, b.key);

/** The essays in bridge order, then oldest first, then key. */
export const readingPath = <W extends Continuable>(works: readonly W[]): readonly W[] =>
  works.filter((w) => w.kind === 'essay').sort((a, b) => compareStrata(a.stratum, b.stratum) || oldestFirst(a, b));

export interface PathPlace<W> {
  /** 1-based. */
  readonly position: number;
  readonly total: number;
  readonly previous: W | null;
  readonly next: W | null;
}

/** Where the work with `key` sits on the path, with its neighbours; null when it is not on it. */
export const placeOnPath = <W extends Continuable>(path: readonly W[], key: string): PathPlace<W> | null => {
  const i = path.findIndex((w) => w.key === key);
  return i < 0
    ? null
    : { position: i + 1, total: path.length, previous: path[i - 1] ?? null, next: path[i + 1] ?? null };
};

export interface Continuation<W> {
  /** The stratum the essay leads to, or null at the end of the bridge. */
  readonly target: Stratum | null;
  /** The next reading on the bridge, or null when nothing else is in the target stratum. */
  readonly next: W | null;
  /** How many works other than the essay the target stratum holds (its page lists them all). */
  readonly inTarget: number;
  /** The closest other works, at most k. */
  readonly related: readonly W[];
}

/**
 * @param self   the essay that ends
 * @param target the stratum it leads to (bridgeTarget), or null
 * @param works  the corpus of its locale (it may include `self`)
 * @param score  closeness of a work to `self`, ≥ 0 (0: nothing in common)
 * @param k      how many related works at most
 */
export const continuation = <W extends Continuable>(
  self: W,
  target: Stratum | null,
  works: readonly W[],
  score: (w: W) => number,
  k = 3,
): Continuation<W> => {
  const others = works.filter((w) => w.key !== self.key);
  const closestFirst = (a: W, b: W): number => score(b) - score(a) || oldestFirst(a, b);
  const there = target === null ? [] : others.filter((w) => w.stratum === target);
  const essays = there.filter((w) => w.kind === 'essay');
  const next = (essays.length > 0 ? essays : there).sort(closestFirst)[0] ?? null;
  const related = others
    .filter((w) => w.key !== next?.key && score(w) > 0)
    .sort((a, b) => score(b) - score(a) || byCodeUnit(a.key, b.key))
    .slice(0, Math.max(0, k));
  return { target, next, inTarget: there.length, related };
};
