/**
 * Localised strings of the ontology views, assembled from the catalogs (shell
 * helper: no UI text is hard-coded in components), and build-time KaTeX.
 */
import katex from 'katex';
import { absurd } from '../../core/algebra/match.ts';
import type { Domain } from '../../core/domain/facets.ts';
import type { ConceptId } from '../../core/domain/identifiers.ts';
import type { Locale } from '../../core/domain/locale.ts';
import { STRATA, type Stratum } from '../../core/domain/strata.ts';
import common from '../../core/i18n/catalogs/common.ts';
import ontology from '../../core/i18n/catalogs/ontology.ts';
import { formatNumber, plural, translator, type Params } from '../../core/i18n/messages.ts';
import { KATEX_OPTIONS, MACROS } from '../../core/latex/macros.ts';
import {
  CATEGORIES,
  RELATION_TYPES,
  RELATIONS,
  mapTextOf,
  type Category,
  type LatticeText,
  type MapText,
  type RelationReason,
  type RelationType,
} from '../../core/ontology/index.ts';

export const ontologyText = (locale: Locale) => {
  const t = translator(ontology, locale);
  const c = translator(common, locale);
  const stratum = (s: Stratum): string => c(`strata.${s}`);
  const category = (k: Category): string => t(`category.${k}`);
  const domain = (d: Domain): string => t(`domain.${d}`);
  const relation = (type: RelationType, direction: 'out' | 'in'): string => t(`rel.${type}.${direction}`);
  const number = (n: number, digits = 3): string =>
    formatNumber(locale, n, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const count = (n: number): string => formatNumber(locale, n);
  const map = (title: string, extra: Partial<MapText> = {}): MapText => mapTextOf(locale, title, extra);
  const lattice = (n: number): LatticeText => ({
    title: t('fca.title'),
    description: t('fca.description'),
    listSummary: t('fca.listSummary', { n: count(n) }),
    extentLabel: t('fca.extent'),
    intentLabel: t('fca.intent'),
    emptyExtent: t('fca.emptyExtent'),
    emptyIntent: t('fca.emptyIntent'),
    more: (k) => t('fca.more', { n: count(k) }),
  });
  /** Names of strata, categories and relations, for islands (sent as a JSON data attribute). */
  const labelMessages = (): Readonly<Record<string, string>> => ({
    ...Object.fromEntries(STRATA.map((s) => [`stratum.${s}`, stratum(s)])),
    ...Object.fromEntries(CATEGORIES.map((k) => [`category.${k}`, category(k)])),
    ...Object.fromEntries(
      RELATION_TYPES.flatMap((r) => [
        [`rel.${r}.out`, relation(r, 'out')],
        [`rel.${r}.in`, relation(r, 'in')],
      ]),
    ),
  });
  const plurals = (key: 'map.neighbours' | 'works.sharedCount', n: number): string =>
    plural(locale, n, { one: t(`${key}.one`), other: t(`${key}.other`) });
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  /**
   * Why two works are related (relationReason), in one line, or undefined when nothing relates them. `label`
   * names a concept as authored: lower-casing would break proper names (Huffman, Fourier, Lyapunov).
   */
  const reason = (r: RelationReason, label: (id: ConceptId) => string): string | undefined => {
    switch (r.kind) {
      case 'shared':
        return t('works.shares', { concepts: list.format(r.concepts.slice(0, 4).map(label)) });
      case 'closest':
        return t('works.closest', { a: label(r.a), b: label(r.b) });
      case 'none':
        return undefined;
      default:
        return absurd(r);
    }
  };
  return { t, c, stratum, category, domain, relation, number, count, map, lattice, labelMessages, plurals, reason };
};

export type OntologyText = ReturnType<typeof ontologyText>;

/** Localised names of every vocabulary property (the relation types and their derived inverses), for JSON-LD. */
export const relationNames = (locale: Locale): Readonly<Record<string, string>> => {
  const { relation } = ontologyText(locale);
  return Object.fromEntries(
    RELATION_TYPES.flatMap((r) => {
      const inverse = RELATIONS[r].inverse;
      return inverse === null
        ? [[r, relation(r, 'out')]]
        : [
            [r, relation(r, 'out')],
            [inverse, relation(r, 'in')],
          ];
    }),
  );
};

/** TeX → HTML + MathML at build time, with the site macros; invalid TeX fails the build. */
export const renderTex = (tex: string, displayMode = false): string =>
  katex.renderToString(tex, { ...KATEX_OPTIONS, macros: { ...MACROS }, displayMode, throwOnError: true });

export type { Params };
