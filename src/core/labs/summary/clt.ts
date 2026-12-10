/**
 * Text alternative of the central limit lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the largest distance
 * between the cumulative distribution of the histogram and the normal, and the support of the standardised sum.
 * Pure; one module per lab, so a lab's chunk carries only its own sentence.
 */
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import { fixed, upTo } from '../format.ts';

export interface CltFigures {
  readonly n: number;
  readonly samples: number;
  readonly distance: number;
  readonly bound: number;
}

export const cltSummary = (locale: Locale, c: CltFigures): string =>
  translator(catalog, locale)('clt.summary', {
    n: upTo(locale, c.n, 0),
    samples: upTo(locale, c.samples, 0),
    d: fixed(locale, c.distance, 4),
    bound: fixed(locale, c.bound, 2),
  });
