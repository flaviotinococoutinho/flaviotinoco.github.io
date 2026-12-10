/**
 * Text alternative of the binary symmetric channel lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the
 * capacity and the bits the simulated transmission flipped. Pure; one module per lab, so a lab's chunk carries
 * only its own sentence.
 */
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import { fixed, list, percent, upTo } from '../format.ts';

export interface ChannelFigures {
  readonly p: number;
  readonly capacity: number;
  readonly flips: number;
  readonly bits: number;
  /** 1-based positions of the flipped bits. */
  readonly positions: readonly number[];
}

/** Positions listed in the summary at most; beyond that only the count is read out. */
const MAX_POSITIONS = 8;

export const channelSummary = (locale: Locale, c: ChannelFigures): string => {
  const t = translator(catalog, locale);
  const positions =
    c.positions.length > 0 && c.positions.length <= MAX_POSITIONS
      ? t('channel.summary.positions', {
          list: list(
            locale,
            c.positions.map((p) => upTo(locale, p, 0)),
          ),
        })
      : '';
  return t('channel.summary', {
    p: fixed(locale, c.p, 3),
    c: t('unit.bitsPerUse', { value: fixed(locale, c.capacity, 3) }),
    flips: upTo(locale, c.flips, 0),
    n: upTo(locale, c.bits, 0),
    rate: percent(locale, c.bits > 0 ? c.flips / c.bits : 0, 1),
    positions,
  });
};
