/**
 * The words of the pipeline lab (model in src/core/labs/pipeline.ts): the fields of a sale, the stages and one
 * letter per stage, the longest pipeline and the essay's pipeline. The parameter table every lab loads
 * (src/core/labs/widgets.ts) reads them, and the bundler puts each module in a single chunk with every export
 * any page uses; defined in pipeline.ts, they would carry the exact joint distribution into the chunk all eight
 * labs share.
 */
export const FIELDS = ['shop', 'period', 'payment', 'amount'] as const;
export type Field = (typeof FIELDS)[number];

export const STAGES = ['dropPayment', 'dropPeriod', 'dropAmount', 'dropShop', 'coarsen', 'typo', 'reformat'] as const;
export type Stage = (typeof STAGES)[number];

/** One letter per stage: the lab's state, permalink and scrolly steps are words over this alphabet. */
export const STAGE_CODE: Readonly<Record<Stage, string>> = {
  dropPayment: 'p',
  dropPeriod: 't',
  dropAmount: 'v',
  dropShop: 's',
  coarsen: 'd',
  typo: 'e',
  reformat: 'f',
};
export const STAGE_ALPHABET = STAGES.map((s) => STAGE_CODE[s]).join('');
/** Longest pipeline the lab keeps. */
export const MAX_STAGES = 6;

/** The default pipeline of the essay's table: extraction drops the payment; the sum per shop drops the rest. */
export const ESSAY_PIPELINE = 'ptv';
