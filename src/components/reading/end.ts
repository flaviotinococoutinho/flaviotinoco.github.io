/**
 * Build-time data of the end of an essay (imperative shell): what the essay leads to — the next reading on the
 * bridge and the closest works (src/core/reading/continuation.ts) — and its place on the reading path, joined
 * with what the view shows of each work: description, date, reading time and the one-line reason.
 *
 * Closeness is the best-match average of Lin similarity between concept sets (src/core/ontology/works.ts), the
 * measure RelatedWorks uses on lab pages, so both kinds of page agree on what "close" means.
 */
import { render } from 'astro:content';
import type { ConceptId } from '../../core/domain/identifiers.ts';
import type { Locale } from '../../core/domain/locale.ts';
import type { Stratum } from '../../core/domain/strata.ts';
import { parseDocumentMeta } from '../../core/fold/meta.ts';
import { bestMatchAverage, relationReason, type Work } from '../../core/ontology/index.ts';
import {
  continuation,
  placeOnPath,
  readingPath,
  type Continuation,
  type PathPlace,
} from '../../core/reading/continuation.ts';
import { essays, labs, type Essay } from '../../adapters/astro/content.ts';
import { siteOntology } from '../ontology/data.ts';
import { ontologyText } from '../ontology/text.ts';

/** A work as the end of an essay shows it. */
export interface EndWork extends Work {
  readonly published: Date;
  readonly description: string;
}

export interface EssayEnd {
  readonly continuation: Continuation<EndWork>;
  /** How many works the page of the target stratum lists (0 at the end of the bridge). */
  readonly targetCount: number;
  /** Why each work of the continuation is close to the essay, in one line, by work key (absent: no reason). */
  readonly reasons: ReadonlyMap<string, string>;
  /** Reading time of the next reading in minutes; null when there is none or it is a lab. */
  readonly nextMinutes: number | null;
  /** The essay's place on the reading path (null only if it is a draft left out of the corpus). */
  readonly place: PathPlace<EndWork> | null;
  /** The first essay of the path: where the last one starts the bridge again. */
  readonly first: EndWork | null;
}

interface Corpus {
  readonly works: readonly EndWork[];
  readonly essays: ReadonlyMap<string, Essay>;
}

const corpora = new Map<Locale, Promise<Corpus>>();

/** The works of a locale with their dates and descriptions, once per build and locale. */
const corpusOf = (locale: Locale): Promise<Corpus> => {
  const cached = corpora.get(locale);
  if (cached !== undefined) return cached;
  const loading = (async (): Promise<Corpus> => {
    const [site, es, ls] = await Promise.all([siteOntology(), essays(locale), labs(locale)]);
    const byKey = new Map<string, { readonly published: Date; readonly description: string }>([
      ...es.map((e) => [`essay:${e.data.translationKey}`, e.data] as const),
      ...ls.map((l) => [`lab:${l.data.translationKey}`, l.data] as const),
    ]);
    const works = site.works[locale].map((w): EndWork => {
      const data = byKey.get(w.key);
      if (data === undefined) throw new Error(`essayEnd: work "${w.key}" has no entry in ${locale}`);
      return { ...w, published: data.published, description: data.description };
    });
    return { works, essays: new Map(es.map((e) => [`essay:${e.data.translationKey}`, e] as const)) };
  })();
  corpora.set(locale, loading);
  return loading;
};

/**
 * The end of the essay with entry id `id` (e.g. 'pt/amostrar-e-decidir'), which leads to `target`
 * (bridgeTarget of its stratum and declared bridge).
 */
export const essayEnd = async (locale: Locale, id: string, target: Stratum | null): Promise<EssayEnd> => {
  const [site, corpus] = await Promise.all([siteOntology(), corpusOf(locale)]);
  const key = site.workOfEntry('essays', id)?.key;
  const self = corpus.works.find((w) => w.key === key);
  if (self === undefined) throw new Error(`essayEnd: essay "${id}" is not a work of ${locale}`);
  const { taxonomy, ic, graph } = site.ontology;

  const scores = new Map(
    corpus.works.map((w) => [
      w.key,
      w.key === self.key ? 0 : bestMatchAverage(taxonomy, ic, self.concepts, w.concepts),
    ]),
  );
  const ends = continuation(self, target, corpus.works, (w) => scores.get(w.key) ?? 0);

  const { reason } = ontologyText(locale);
  const label = (cid: ConceptId): string => graph.concepts.get(cid)?.prefLabel[locale] ?? cid;
  const reasons = new Map(
    [ends.next, ...ends.related].flatMap((w) => {
      const r = w === null ? undefined : reason(relationReason(taxonomy, ic, self, w), label);
      return w === null || r === undefined ? [] : [[w.key, r] as const];
    }),
  );

  const nextEntry = ends.next === null ? undefined : corpus.essays.get(ends.next.key);
  let nextMinutes: number | null = null;
  if (nextEntry !== undefined) {
    const decoded = parseDocumentMeta((await render(nextEntry)).remarkPluginFrontmatter);
    if (!decoded.ok)
      throw new Error(`essayEnd: essay "${nextEntry.id}" has no reading metadata: ${decoded.error.join('; ')}`);
    nextMinutes = decoded.value.readingMinutes;
  }

  const path = readingPath(corpus.works);
  return {
    continuation: ends,
    targetCount: target === null ? 0 : corpus.works.filter((w) => w.stratum === target).length,
    reasons,
    nextMinutes,
    place: placeOnPath(path, self.key),
    first: path[0] ?? null,
  };
};
