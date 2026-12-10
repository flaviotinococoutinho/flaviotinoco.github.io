/**
 * Navigation between pages, declared rather than scripted (pure; ADR 0015).
 *
 * 1. The opt-in. A cross-document view transition (CSS View Transitions Level 2, §2) runs only between pages
 *    that both declare `@view-transition { navigation: auto }`, and the new page's declaration must be known
 *    when its <body> starts. Chromium computes the opt-in then (ViewTransitionSupplement::WillInsertBody) and
 *    checks it at the reveal, the first rendering opportunity, before that frame updates the style: a rule from
 *    an external stylesheet that arrives after <body> is seen only if something updated the style in between,
 *    and otherwise the transition is skipped ("ViewTransition opt-in disabled"; 5 of 24 navigations in the
 *    measurement of ADR 0015, none with the rule inline). So the rule is inline in every <head>
 *    (VIEW_TRANSITION_OPT_IN), allowed by the CSP through its hash.
 *
 * 2. Morph names. The transition pairs the elements of the old and the new page that carry the same
 *    `view-transition-name` and animates one into the other. A work's title carries one name wherever it
 *    appears: the work's form and translation key, language-neutral, so switching language morphs a heading
 *    into its translation. A name must be unique on a page (a duplicate cancels the whole transition). The
 *    stylesheet (motion.css) applies it by role: the heading of the work's own page is always named, a title
 *    elsewhere only while the reader follows its link (under the pointer, or holding the focus). The title
 *    that morphs into the heading is the one the reader chose, and no other title flies across the screen to
 *    meet a heading it shares a name with.
 *
 * 3. Speculation rules (HTML Standard, "speculative loading"; Speculation Rules API). Links to other pages of
 *    the site are prerendered when the reader shows intent ("moderate" eagerness: a 200 ms hover or a pointer
 *    down on desktop, Chrome's viewport heuristics on phones), so the page is already rendered when it is
 *    opened and the transition plays without waiting for the network. The rules are JSON in a
 *    <script type="speculationrules">, allowed by the CSP through their hash (BaseLayout); browsers without
 *    the API ignore them and navigate as before.
 */
import type { WorkKind } from '../ontology/works.ts';

const KINDS: readonly WorkKind[] = ['essay', 'lab'];
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The view-transition-name of a work's title: a CSS <custom-ident> (letters, digits, hyphens; never `none`). */
export const morphName = (kind: WorkKind, translationKey: string): string => `vt-${kind}-${translationKey}`;

/** The morph name of a work from its site key (`<form>:<translation key>`, src/core/ontology/works.ts), or null. */
export const morphNameOfWork = (key: string): string | null => {
  const m = /^([a-z]+):(.+)$/.exec(key);
  const kind = KINDS.find((k) => k === m?.[1]);
  const translationKey = m?.[2];
  return kind === undefined || translationKey === undefined || !KEY.test(translationKey)
    ? null
    : morphName(kind, translationKey);
};

/** Where a work's morph name stands: the heading of the work's own page, or a title linking to the work. */
export type MorphRole = 'heading' | 'title';

/**
 * The attributes that offer an element to the morph (motion.css names it from --morph according to its role).
 * The element must be a single box (a block, or an inline-block, as motion.css makes every named link and
 * span), because a named element split across lines cancels the whole transition (CSS View Transitions 1,
 * "capture the old state": fragmented elements).
 */
export const morphAttributes = (name: string | null, role: MorphRole): Readonly<Record<string, string>> =>
  name === null ? {} : { 'data-morph': role, style: `--morph: ${name}` };

/** The cross-document view-transition opt-in that every <head> carries inline (point 1), as hashed. */
export const VIEW_TRANSITION_OPT_IN = '@view-transition{navigation:auto}';

/** The inverse of morphName on its image (form + slug-shaped key); null for any other string. */
export const parseMorphName = (name: string): { readonly kind: WorkKind; readonly translationKey: string } | null => {
  const m = /^vt-([a-z]+)-(.+)$/.exec(name);
  const kind = KINDS.find((k) => k === m?.[1]);
  const translationKey = m?.[2];
  return kind === undefined || translationKey === undefined || !KEY.test(translationKey)
    ? null
    : { kind, translationKey };
};

export type Eagerness = 'conservative' | 'moderate' | 'eager' | 'immediate';

export type Predicate =
  | { readonly href_matches: string }
  | { readonly selector_matches: string }
  | { readonly and: readonly Predicate[] }
  | { readonly not: Predicate };

export interface DocumentRule {
  readonly where: Predicate;
  readonly eagerness: Eagerness;
}

export interface SpeculationRules {
  readonly prerender: readonly DocumentRule[];
}

/** URL Pattern syntax characters (WHATWG URL Pattern, §1.4), escaped so a base path matches literally. */
const escapePattern = (path: string): string => path.replace(/[\\:*?+(){}]/g, (c) => `\\${c}`);

/**
 * Links that leave the reading flow: a download, rel=nofollow, another browsing context (target), or a place in
 * the same page (a fragment, e.g. the contents or a note).
 */
export const NOT_SPECULATED = 'a[download], a[rel~="nofollow"], a[target], a[href^="#"]';

/**
 * The rules of every page under `base` (the site's base path, with leading and trailing slash): its pages end
 * with "/" (trailingSlash 'always') and its files (feeds, JSON, share cards) with an extension, so the pattern,
 * the base followed by any path that ends in a slash, selects exactly the pages below the base. The pattern is
 * relative: origin and port are the document's, and query and fragment match anything.
 */
export const speculationRules = (base: string): SpeculationRules => ({
  prerender: [
    {
      where: {
        and: [{ href_matches: `${escapePattern(base)}*/` }, { not: { selector_matches: NOT_SPECULATED } }],
      },
      eagerness: 'moderate',
    },
  ],
});
