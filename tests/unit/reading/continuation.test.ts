import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { STRATA, compareStrata, type Stratum } from '../../../src/core/domain/strata.ts';
import { continuation, placeOnPath, readingPath, type Continuable } from '../../../src/core/reading/continuation.ts';
import { bridgeTarget } from '../../../src/core/reading/essay.ts';

interface W extends Continuable {
  readonly score: number;
}

const DAY = 86_400_000;
const work = (key: string, kind: W['kind'], stratum: Stratum, day: number, score = 0): W => ({
  key,
  kind,
  stratum,
  published: new Date(Date.UTC(2026, 9, 1) + day * DAY),
  score,
});

/** A corpus: unique keys; few days and scores, so that ties happen and the tie-breaks are exercised. */
const corpus = fc
  .uniqueArray(
    fc.record({
      key: fc.stringMatching(/^[a-z]{1,3}$/),
      kind: fc.constantFrom<W['kind']>('essay', 'lab'),
      stratum: fc.constantFrom(...STRATA),
      day: fc.integer({ min: 0, max: 4 }),
      score: fc.constantFrom(0, 0.25, 0.5, 1),
    }),
    { selector: (w) => w.key, minLength: 1, maxLength: 24 },
  )
  .map((ws) => ws.map((w) => work(w.key, w.kind, w.stratum, w.day, w.score)));

const keys = (ws: readonly W[]): readonly string[] => ws.map((w) => w.key);
const score = (w: W): number => w.score;

describe('the reading path (essays in bridge order, then oldest first, then key)', () => {
  test.prop([corpus])('is exactly the essays, sorted by stratum, date and key', (ws) => {
    const path = readingPath(ws);
    expect([...keys(path)].sort()).toEqual([...keys(ws.filter((w) => w.kind === 'essay'))].sort());
    for (const [a, b] of path.slice(1).map((w, i) => [path[i] as W, w] as const)) {
      const order =
        compareStrata(a.stratum, b.stratum) ||
        a.published.valueOf() - b.published.valueOf() ||
        (a.key < b.key ? -1 : 1);
      expect(order, `${a.key} before ${b.key}`).toBeLessThan(0);
    }
  });

  const permuted = corpus.chain((ws) =>
    fc.tuple(fc.constant(ws), fc.shuffledSubarray(ws, { minLength: ws.length, maxLength: ws.length })),
  );

  test.prop([permuted])('does not depend on the order of the corpus', ([ws, shuffled]) => {
    expect(keys(readingPath(shuffled))).toEqual(keys(readingPath(ws)));
  });

  test.prop([corpus])('places every essay with its neighbours, and nothing else', (ws) => {
    const path = readingPath(ws);
    path.forEach((w, i) => {
      expect(placeOnPath(path, w.key)).toEqual({
        position: i + 1,
        total: path.length,
        previous: path[i - 1] ?? null,
        next: path[i + 1] ?? null,
      });
    });
    for (const lab of ws.filter((w) => w.kind === 'lab')) expect(placeOnPath(path, lab.key)).toBeNull();
  });

  it('reads the corpus of the site in the order of the bridge', () => {
    const path = readingPath([
      work('the-second-flag', 'essay', 'formal', 40),
      work('from-sign-to-information', 'essay', 'philosophy', 10),
      work('change-without-breaking', 'essay', 'value', 43),
      work('entropy', 'lab', 'formal', 10),
      work('the-record-is-not-the-thing', 'essay', 'philosophy', 43),
      work('sample-and-decide', 'essay', 'theory', 10),
    ]);
    expect(keys(path)).toEqual([
      'from-sign-to-information',
      'the-record-is-not-the-thing',
      'sample-and-decide',
      'the-second-flag',
      'change-without-breaking',
    ]);
    expect(placeOnPath(path, 'sample-and-decide')).toMatchObject({ position: 3, total: 5 });
    expect(placeOnPath(path, 'from-sign-to-information')?.previous).toBeNull();
    expect(placeOnPath(path, 'change-without-breaking')?.next).toBeNull();
  });
});

describe('the continuation of an essay', () => {
  const essayOf = (ws: readonly W[]): fc.Arbitrary<W> => fc.constantFrom(...ws);
  const withSelf = corpus.chain((ws) => fc.tuple(fc.constant(ws), essayOf(ws), fc.constantFrom(...STRATA, null)));

  test.prop([withSelf])(
    'leads to the closest essay of the target stratum, else its closest lab',
    ([ws, self, target]) => {
      const { next, inTarget } = continuation(self, target, ws, score);
      const there = ws.filter((w) => w.key !== self.key && w.stratum === target);
      expect(inTarget).toBe(target === null ? 0 : there.length);
      if (there.length === 0) {
        expect(next).toBeNull();
        return;
      }
      expect(next).not.toBeNull();
      if (next === null) return;
      expect(next.stratum).toBe(target);
      expect(next.key).not.toBe(self.key);
      const essays = there.filter((w) => w.kind === 'essay');
      const pool = essays.length > 0 ? essays : there;
      expect(pool).toContain(next);
      // No candidate is closer, nor as close and older, nor as close, as old and earlier by key.
      for (const w of pool) {
        if (w === next) continue;
        const better =
          w.score > next.score ||
          (w.score === next.score && w.published < next.published) ||
          (w.score === next.score && w.published.valueOf() === next.published.valueOf() && w.key < next.key);
        expect(better, `${w.key} should have been chosen over ${next.key}`).toBe(false);
      }
    },
  );

  test.prop([withSelf, fc.integer({ min: 0, max: 6 })])(
    'relates the k closest other works, never the essay nor its next reading',
    ([ws, self, target], k) => {
      const { next, related } = continuation(self, target, ws, score, k);
      expect(related.length).toBeLessThanOrEqual(k);
      const excluded = new Set([self.key, next?.key]);
      for (const w of related) {
        expect(excluded.has(w.key)).toBe(false);
        expect(w.score).toBeGreaterThan(0);
      }
      expect(new Set(keys(related)).size).toBe(related.length);
      const eligible = ws.filter((w) => !excluded.has(w.key) && w.score > 0);
      expect(related.length).toBe(Math.min(k, eligible.length));
      // The chosen are the top of the eligible ones: none left out is closer than the farthest chosen.
      const last = related.at(-1);
      if (last !== undefined)
        for (const w of eligible.filter((e) => !related.includes(e))) expect(w.score).toBeLessThanOrEqual(last.score);
      for (let i = 1; i < related.length; i++)
        expect((related[i - 1] as W).score).toBeGreaterThanOrEqual((related[i] as W).score);
    },
  );

  test.prop([
    withSelf.chain(([ws, self, target]) =>
      fc.tuple(
        fc.constant([ws, self, target] as const),
        fc.shuffledSubarray(ws, { minLength: ws.length, maxLength: ws.length }),
      ),
    ),
  ])('does not depend on the order of the corpus', ([[ws, self, target], shuffled]) => {
    const a = continuation(self, target, ws, score);
    const b = continuation(self, target, shuffled, score);
    expect(b.next?.key).toBe(a.next?.key);
    expect(keys(b.related)).toEqual(keys(a.related));
  });

  it('offers one essay after a theory essay, not the eleven works of the formal stratum', () => {
    const self = work('sample-and-decide', 'essay', 'theory', 10, 1);
    const ws = [
      self,
      work('choosing-costs-bits', 'essay', 'formal', 10, 0.4),
      work('the-second-flag', 'essay', 'formal', 40, 0.2),
      work('the-pipeline-creates-no-information', 'essay', 'formal', 44, 0.6),
      ...['sampling', 'noisy-channel', 'entropy', 'flags', 'fourier', 'central-limit', 'logistic', 'pipeline'].map(
        (key, i) => work(key, 'lab', 'formal', 10, i === 0 ? 0.9 : 0.1),
      ),
    ];
    const c = continuation(self, bridgeTarget('theory', undefined), ws, score);
    expect(c.target).toBe('formal');
    expect(c.next?.key).toBe('the-pipeline-creates-no-information');
    expect(c.inTarget).toBe(11);
    expect(keys(c.related)).toEqual(['sampling', 'choosing-costs-bits', 'the-second-flag']);
  });

  it('ends the bridge with related works instead of a dead end', () => {
    const self = work('change-without-breaking', 'essay', 'value', 43);
    const ws = [self, work('the-second-flag', 'essay', 'formal', 40, 0.3), work('flags', 'lab', 'formal', 44, 0.5)];
    const c = continuation(self, bridgeTarget('value', undefined), ws, score);
    expect(c).toMatchObject({ target: null, next: null, inTarget: 0 });
    expect(keys(c.related)).toEqual(['flags', 'the-second-flag']);
  });
});
