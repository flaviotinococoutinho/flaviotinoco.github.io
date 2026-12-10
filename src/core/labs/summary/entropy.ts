/**
 * Text alternative of the entropy lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the entropy of the text,
 * the mean length of its Huffman code, its conditional entropy and its most frequent symbol. Pure; one module per
 * lab, so a lab's chunk carries only its own sentence.
 */
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import type { SymbolUnit } from '../entropy.ts';
import { fixed, percent, upTo } from '../format.ts';

export interface EntropyFiguresInput {
  readonly unit: SymbolUnit;
  readonly total: number;
  readonly distinct: number;
  readonly entropy: number;
  readonly conditional: number;
  readonly meanLength: number;
  /** Label of the most frequent symbol and its share of the text. */
  readonly top: string | null;
  readonly topShare: number;
}

export const entropySummary = (locale: Locale, e: EntropyFiguresInput): string => {
  const t = translator(catalog, locale);
  const bits = (v: number): string => t('unit.bitsPerSymbol', { value: fixed(locale, v, 3) });
  if (e.total === 0 || e.top === null) return t('entropy.summary.empty');
  if (e.distinct === 1) return t('entropy.summary.single', { top: e.top, total: upTo(locale, e.total, 0) });
  return t('entropy.summary', {
    total: upTo(locale, e.total, 0),
    unit: t(`entropy.unit.${e.unit}`),
    distinct: upTo(locale, e.distinct, 0),
    h: bits(e.entropy),
    l: bits(e.meanLength),
    cond: bits(e.conditional),
    top: e.top,
    share: percent(locale, e.topShare, 1),
  });
};
