/**
 * Text alternative of the logistic map lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the cycle the orbit
 * settles on, or its chaos, and the Lyapunov exponent with its sign. Pure; one module per lab, so a lab's chunk
 * carries only its own sentence.
 */
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import { fixed, upTo } from '../format.ts';
import { exponentSign } from '../logistic.ts';

export interface LogisticFigures {
  readonly r: number;
  readonly x0: number;
  readonly lambda: number;
  readonly period: number | null;
}

export const logisticSummary = (locale: Locale, l: LogisticFigures): string => {
  const t = translator(catalog, locale);
  return t('logistic.summary', {
    r: fixed(locale, l.r, 3),
    x0: fixed(locale, l.x0, 2),
    behaviour:
      l.period === null ? t('logistic.summary.chaos') : t('logistic.summary.cycle', { n: upTo(locale, l.period, 0) }),
    lambda: fixed(locale, l.lambda, 3),
    sign: t(`logistic.sign.${exponentSign(l.lambda)}`),
  });
};
