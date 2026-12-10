/**
 * Text alternative of the Fourier series lab (WCAG 2.2 SC 1.1.1): one sentence per state, with the error of the
 * partial sum on a continuous wave, or its crest next to a jump against Gibbs's limit. Pure; one module per lab, so
 * a lab's chunk carries only its own sentence.
 */
import type { Locale } from '../../domain/locale.ts';
import catalog from '../../i18n/catalogs/labs.ts';
import { translator } from '../../i18n/messages.ts';
import { capitalize, fixed, percent, upTo } from '../format.ts';
import { GIBBS_FRACTION, type Crest, type Waveform } from '../fourier.ts';

export interface FourierFigures {
  readonly wave: Waveform;
  readonly harmonics: number;
  readonly sigma: boolean;
  readonly crest: Crest | null;
  /** Largest |S_N − wave| over the plotted points (used for the continuous wave). */
  readonly maxError: number;
}

export const fourierSummary = (locale: Locale, f: FourierFigures): string => {
  const t = translator(catalog, locale);
  const common = {
    wave: t(`fourier.wave.${f.wave}`),
    n: upTo(locale, f.harmonics, 0),
    sigma: f.sigma ? t('fourier.withSigma') : '',
  };
  if (f.crest === null)
    return capitalize(t('fourier.summary.continuous', { ...common, error: fixed(locale, f.maxError, 3) }));
  if (f.crest.fraction <= 0)
    return capitalize(t('fourier.summary.below', { ...common, peak: fixed(locale, f.crest.peak, 3) }));
  return capitalize(
    t('fourier.summary.jump', {
      ...common,
      peak: fixed(locale, f.crest.peak, 3),
      overshoot: percent(locale, f.crest.fraction, 2),
      limit: percent(locale, GIBBS_FRACTION, 2),
    }),
  );
};
