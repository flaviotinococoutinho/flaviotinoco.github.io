import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { speculationScript, viewTransitionStyle } from '../../../src/adapters/astro/navigation.ts';
import {
  NOT_SPECULATED,
  VIEW_TRANSITION_OPT_IN,
  morphAttributes,
  morphName,
  morphNameOfWork,
  parseMorphName,
  speculationRules,
} from '../../../src/core/chrome/transition.ts';

/** Translation keys as the content schema accepts them (parseTranslationKey: lowercase words joined by hyphens). */
const translationKey = fc
  .array(fc.stringMatching(/^[a-z0-9]{1,6}$/), { minLength: 1, maxLength: 4 })
  .map((parts) => parts.join('-'));
const kind = fc.constantFrom('essay' as const, 'lab' as const);

/** CSS Syntax 3 §4.3.11: an identifier that needs no escape; CSS Values 4 §3.2: not a CSS-wide keyword nor `none`. */
const isPlainIdent = (s: string): boolean =>
  /^-?[a-z_][a-z0-9_-]*$/i.test(s) &&
  !['none', 'auto', 'initial', 'inherit', 'unset', 'revert', 'revert-layer', 'default'].includes(s);

describe('morph names of works (view-transition-name)', () => {
  test.prop([kind, translationKey])('round-trip: parse ∘ name = id', (k, key) => {
    expect(parseMorphName(morphName(k, key))).toEqual({ kind: k, translationKey: key });
  });

  test.prop([kind, translationKey, kind, translationKey])('are distinct for distinct works', (k1, t1, k2, t2) => {
    fc.pre(k1 !== k2 || t1 !== t2);
    expect(morphName(k1, t1)).not.toBe(morphName(k2, t2));
  });

  test.prop([kind, translationKey])('are custom identifiers that need no escaping', (k, key) => {
    expect(isPlainIdent(morphName(k, key))).toBe(true);
  });

  test.prop([kind, translationKey, fc.constantFrom('heading' as const, 'title' as const)])(
    'follow the site key of a work (form:translation key), and carry their role to the stylesheet',
    (k, key, role) => {
      expect(morphNameOfWork(`${k}:${key}`)).toBe(morphName(k, key));
      expect(morphAttributes(morphNameOfWork(`${k}:${key}`), role)).toEqual({
        'data-morph': role,
        style: `--morph: ${morphName(k, key)}`,
      });
    },
  );

  it('offers nothing for a key that is not a work', () => {
    for (const key of ['', 'essay', 'essay:', 'map:entropy', 'essay:Entropy', 'concept:entropy'])
      expect(morphNameOfWork(key), key).toBeNull();
    expect(morphAttributes(null, 'heading')).toEqual({});
    expect(morphAttributes(null, 'title')).toEqual({});
  });

  it('rejects names it did not make', () => {
    for (const name of [
      '',
      'none',
      'site-header',
      'vt-essay-',
      'vt-map-entropy',
      'vt-essay-Entropy',
      'vt-lab-a--b',
      'vt-essay-a_b',
    ])
      expect(parseMorphName(name), name).toBeNull();
    expect(parseMorphName('vt-lab-noisy-channel')).toEqual({ kind: 'lab', translationKey: 'noisy-channel' });
  });
});

describe('speculation rules', () => {
  it('prerenders the pages under the base path at moderate eagerness, never the excluded links', () => {
    expect(speculationRules('/flaviotinoco.github.io/')).toEqual({
      prerender: [
        {
          where: {
            and: [{ href_matches: '/flaviotinoco.github.io/*/' }, { not: { selector_matches: NOT_SPECULATED } }],
          },
          eagerness: 'moderate',
        },
      ],
    });
  });

  it('escapes URL Pattern syntax in the base, so it matches literally', () => {
    const where = speculationRules('/a+b(c)/:d*/').prerender[0]?.where;
    expect(where !== undefined && 'and' in where ? where.and[0] : null).toEqual({
      href_matches: '/a\\+b\\(c\\)/\\:d\\*/*/',
    });
  });

  it('excludes downloads, nofollow, other browsing contexts and fragments of the same page', () => {
    for (const selector of ['a[download]', 'a[rel~="nofollow"]', 'a[target]', 'a[href^="#"]'])
      expect(NOT_SPECULATED.split(', ')).toContain(selector);
  });

  test.prop([fc.stringMatching(/^\/(?:[a-z0-9.-]+\/)*$/)])(
    'are carried as JSON the CSP allows by its hash, and read back without loss',
    (base) => {
      const { text, hash } = speculationScript(base);
      expect(JSON.parse(text)).toEqual(speculationRules(base));
      expect(hash).toBe(`sha256-${createHash('sha256').update(text).digest('base64')}`);
      // Nothing in the text can close the element early (HTML Standard, "restrictions for contents of script elements").
      expect(text).not.toMatch(/<\/script|<!--/i);
    },
  );
});

describe('the view-transition opt-in', () => {
  it('is the unconditional @view-transition rule, carried inline with the hash the CSP allows', () => {
    const { text, hash } = viewTransitionStyle();
    expect(text).toBe(VIEW_TRANSITION_OPT_IN);
    expect(text).toBe('@view-transition{navigation:auto}');
    expect(hash).toBe(`sha256-${createHash('sha256').update(text).digest('base64')}`);
    // Nothing in the text can close the element early (HTML Standard, raw text elements).
    expect(text).not.toMatch(/<\/style|<!--/i);
  });
});
