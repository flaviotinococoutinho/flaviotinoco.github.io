/**
 * Text alternative of the sampling lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the sampling rate against
 * twice the frequency, and the alias when there is one. Pure; one module per lab, so a lab's chunk carries only
 * its own sentence.
 */
import { absurd } from '../../algebra/match.ts';
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import { fixed, frequency, upTo } from '../format.ts';
import { samplingRegime } from '../sampling.ts';

export interface SamplingFigures {
  readonly f: number;
  readonly fs: number;
  readonly phase: number;
  readonly alias: number;
  /** Largest |sample| (the critical case depends on it). */
  readonly amplitude: number;
}

export const samplingSummary = (locale: Locale, s: SamplingFigures): string => {
  const t = translator(catalog, locale);
  const base = { f: frequency(locale, s.f), fs: frequency(locale, s.fs), twice: frequency(locale, 2 * s.f) };
  const regime = samplingRegime(s.f, s.fs);
  switch (regime) {
    case 'faithful':
      return t('sampling.summary.faithful', { ...base, perCycle: upTo(locale, s.fs / s.f, 2) });
    case 'critical':
      return t('sampling.summary.critical', {
        ...base,
        phase: t('unit.degrees', { value: upTo(locale, s.phase, 0) }),
        amplitude: fixed(locale, s.amplitude, 2),
      });
    case 'aliased':
      return s.alias < 1e-9 * Math.max(1, s.fs)
        ? t('sampling.summary.constant', base)
        : t('sampling.summary.aliased', { ...base, alias: frequency(locale, s.alias) });
    default:
      return absurd(regime);
  }
};
