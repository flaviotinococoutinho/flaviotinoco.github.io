/**
 * Navigation between works (ADR 0015), on the built site.
 *
 *  - The opt-in: every page, the 404 included, carries `@view-transition { navigation: auto }` in an inline
 *    <style> of its <head>, applied (the CSP allows it by its hash; the guard fixture fails the test on any
 *    violation). Chromium must know the opt-in when <body> starts; from a stylesheet it was missed on a fifth
 *    of the navigations (ADR 0015).
 *  - Speculation rules: every page declares exactly one rule set, which is valid JSON and allowed by the CSP.
 *    Its URL pattern, read by the browser's own URLPattern, selects every link of the page to a page of the site
 *    and no file (feeds, JSON, share cards).
 *  - Morph names: every name on a page belongs to a work (vt-<form>-<translation key>), none repeats (a duplicate
 *    cancels the whole transition), and every element offered to the morph is a single box (a fragmented one
 *    cancels it too).
 *  - The morph: the title the reader follows, with the pointer or the keyboard, is animated into the heading of
 *    the work, and a heading into its translation when the language changes; a link that is not the title
 *    leaves the heading unpaired, though the work's title is on the next page. Going back carries the heading
 *    home where the browser keeps the page (the back/forward cache, which Playwright turns off by default).
 *  - The end of an essay: one next reading or the end of the bridge, at most three related works, and the path
 *    with the essay's position and its rel=prev / rel=next neighbours.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, settle, test } from './support/fixtures.ts';
import { COORDS, hasNotFoundPage, loadSitePages } from './support/site.ts';

const pages = loadSitePages();
const ESSAY = /^(?:pt\/ensaios|en\/essays)\/[^/]+\/$/;
const essays = pages.filter((p) => ESSAY.test(p.path));
const MORPH = /^vt-(?:essay|lab)-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const OPT_IN = '@view-transition{navigation:auto}';

/** The inline opt-in of the page: its text, and the navigation of the rule the browser applied (null if none). */
const optInOf = (page: Page): Promise<{ readonly text: string | null; readonly navigation: string | null }> =>
  page.evaluate(() => {
    const style = document.head.querySelector('style');
    const rule = style?.sheet?.cssRules[0];
    return {
      text: style?.textContent ?? null,
      navigation: rule !== undefined && 'navigation' in rule ? String(rule.navigation) : null,
    };
  });

interface Rules {
  readonly prerender: readonly {
    readonly where: {
      readonly and: readonly [
        { readonly href_matches: string },
        { readonly not: { readonly selector_matches: string } },
      ];
    };
    readonly eagerness: string;
  }[];
}

test.describe('opt-in, speculation rules and morph names', () => {
  for (const { path } of pages) {
    test(`/${path}`, async ({ page }) => {
      await page.goto(path);
      expect(await optInOf(page), 'the view-transition opt-in, inline in the head and applied').toEqual({
        text: OPT_IN,
        navigation: 'auto',
      });
      const found = await page.evaluate(() => ({
        rules: [...document.querySelectorAll('script[type="speculationrules"]')].map((s) => s.textContent),
        inHead: document.head.querySelectorAll('script[type="speculationrules"]').length,
        names: [...document.querySelectorAll<HTMLElement>('[data-morph]')].map((el) => ({
          name: el.style.getPropertyValue('--morph').trim(),
          display: getComputedStyle(el).display,
          tag: el.localName,
        })),
      }));
      expect(found.rules, 'one rule set').toHaveLength(1);
      expect(found.inHead, 'in the head').toBe(1);
      const rules = JSON.parse(found.rules[0] ?? '') as Rules;
      expect(rules.prerender.map((r) => r.eagerness)).toEqual(['moderate']);

      const names = found.names.map((n) => n.name);
      expect(
        names.filter((n, i) => names.indexOf(n) !== i),
        'a morph name appears twice',
      ).toEqual([]);
      for (const n of found.names) {
        expect(n.name, `<${n.tag}> carries a work's morph name`).toMatch(MORPH);
        expect(n.display, `<${n.tag}> named ${n.name} is a single box`).not.toBe('inline');
      }
    });
  }
});

test('the 404 page opts in like every other page', async ({ page, guard }) => {
  test.skip(!hasNotFoundPage(), 'the build has no 404.html yet');
  // The browser logs the 404 status of the document itself.
  guard.allow(/status of 404/);
  await page.goto('ft-e2e-page-that-does-not-exist/');
  expect(await optInOf(page)).toEqual({ text: OPT_IN, navigation: 'auto' });
});

test('the rules select the pages of the site and none of its files', async ({ page }) => {
  const essay = essays[0]?.path ?? '';
  await page.goto(essay);
  const verdict = await page.evaluate((base) => {
    const text = document.querySelector('script[type="speculationrules"]')?.textContent ?? '{}';
    const rules = JSON.parse(text) as {
      readonly prerender: readonly { readonly where: { readonly and: readonly [{ readonly href_matches: string }] } }[];
    };
    const pattern = new URLPattern(rules.prerender[0]?.where.and[0].href_matches ?? '', location.href);
    // The attribute, not .href: an <a> inside an inline SVG has an SVGAnimatedString there.
    const pageLinks = [...document.querySelectorAll('a[href]')]
      .map((a) => new URL(a.getAttribute('href') ?? '', document.baseURI))
      .filter((u) => u.origin === location.origin && u.pathname.startsWith(base) && u.pathname.endsWith('/'))
      .filter((u) => u.pathname !== base);
    const files = [`${base}pt/rss.xml`, `${base}en/palette.json`, `${base}card/essay/x.png`, `${base}pagefind/x.js`];
    return {
      pages: pageLinks.length,
      missed: pageLinks.filter((u) => !pattern.test(u.href)).map((u) => u.pathname),
      withQuery: pattern.test(new URL(`${base}pt/?q=1#x`, location.href).href),
      files: files.filter((f) => pattern.test(new URL(f, location.href).href)),
      elsewhere: pattern.test('https://example.org/pt/'),
    };
  }, COORDS.base);
  expect(verdict.pages, 'the essay links to other pages').toBeGreaterThan(10);
  expect(verdict.missed, 'pages the rules leave out').toEqual([]);
  expect(verdict.withQuery, 'query and fragment do not matter').toBe(true);
  expect(verdict.files, 'files the rules would prerender').toEqual([]);
  expect(verdict.elsewhere, 'another origin').toBe(false);
});

test.describe('the morph', () => {
  // The groups of the last view transition into this document that paired an old element with a new one (every
  // reveal: a load, or a page restored from the back/forward cache, which keeps its listeners). An element on one
  // side only has no group animation, so it is not listed.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const record: { groups: string[] } = { groups: [] };
      (window as unknown as { __ftMorph: typeof record }).__ftMorph = record;
      // A skipped transition rejects `ready`; the guard fixture reports it (an uncaught rejection) where it matters.
      addEventListener('pagereveal', (event) => {
        record.groups = [];
        void event.viewTransition?.ready.then(
          () => {
            record.groups = document
              .getAnimations()
              .map((a) => (a.effect instanceof KeyframeEffect ? (a.effect.pseudoElement ?? '') : ''))
              .filter((p) => p.startsWith('::view-transition-group('));
          },
          () => undefined,
        );
      });
    });
  });
  const groups = (page: Page): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { __ftMorph?: { groups: string[] } }).__ftMorph?.groups ?? []);
  const nameOf = (locator: Locator): Promise<string> =>
    locator.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--morph').trim());
  const group = (name: string): string => `::view-transition-group(${name})`;

  test('the title the reader follows becomes the heading of the work', async ({ page }) => {
    await page.goto('pt/ensaios/');
    await settle(page);
    const title = page.locator('.essay-card__title[data-morph]').first();
    const name = await nameOf(title);
    await title.locator('a').click();
    await page.waitForURL((url) => ESSAY.test(url.pathname.slice(COORDS.base.length)));
    await expect.poll(() => groups(page)).toContain(group(name));
    expect(await nameOf(page.locator('.essay__title'))).toBe(name);
  });

  test('with the keyboard as with the pointer', async ({ page }) => {
    await page.goto('pt/ensaios/');
    await settle(page);
    const title = page.locator('.essay-card__title[data-morph]').nth(1);
    const name = await nameOf(title);
    await title.locator('a').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL((url) => ESSAY.test(url.pathname.slice(COORDS.base.length)));
    await expect.poll(() => groups(page)).toContain(group(name));
  });

  test('a link that is not the title leaves the heading unpaired', async ({ page }) => {
    // From an essay to the essays index by the header: the essay's title is on the index, but the reader did not
    // follow it, so the heading fades with the page instead of flying to wherever the title is listed.
    const essay = essays.find((p) => p.locale === 'pt-BR')?.path ?? '';
    await page.goto(essay);
    await settle(page);
    const name = await nameOf(page.locator('.essay__title'));
    await page.locator('.site-nav__link[href$="/pt/ensaios/"]').click();
    await page.waitForURL((url) => url.pathname.endsWith('/pt/ensaios/'));
    await expect.poll(() => groups(page), 'the transition ran').toContain(group('root'));
    expect(await groups(page)).not.toContain(group(name));
    const listed = page.locator(`.essay-card__title[style*="${name}"]`);
    await expect(listed, "the work's title is on the page").toHaveCount(1);
  });

  test('the heading of an essay becomes its translation when the language changes', async ({ page }) => {
    const essay = essays.find((p) => p.locale === 'pt-BR')?.path ?? '';
    await page.goto(essay);
    await settle(page);
    const name = await nameOf(page.locator('.essay__title'));
    await page.locator('a.lang-switch').click();
    await page.waitForURL((url) => url.pathname.includes('/en/essays/'));
    await expect.poll(() => groups(page)).toContain(group(name));
    expect(await nameOf(page.locator('.essay__title'))).toBe(name);
  });
});

test.describe('the end of an essay', () => {
  for (const { path } of essays) {
    test(`/${path}`, async ({ page }) => {
      await page.goto(path);
      const footer = page.locator('.essay__footer');
      const next = footer.locator('.continuation__next');
      const end = footer.locator('.continuation__end');
      expect((await next.count()) + (await end.count()), 'a next reading or the end of the bridge').toBe(1);
      if ((await next.count()) === 1) {
        await expect(next.locator('.stratum-label'), 'the stratum of the next reading, glyph and label').toHaveCount(1);
        await expect(next.locator('.continuation__title a')).toHaveAttribute('href', /\/$/);
      }
      expect(await footer.locator('.continuation__related .related-works__item').count()).toBeLessThanOrEqual(3);

      const way = footer.locator('nav.reading-path');
      await expect(way).toHaveCount(1);
      await expect(way).toHaveAttribute('aria-label', /\S/);
      await expect(way.locator('.reading-path__position')).toHaveText(/\b\d+\b.*\b\d+\b/);
      for (const rel of ['prev', 'next'] as const) {
        const link = way.locator(`a[rel="${rel}"]`);
        if ((await link.count()) === 0) continue;
        const href = (await link.getAttribute('href')) ?? '';
        expect(ESSAY.test(href.slice(COORDS.base.length)), `rel=${rel} leads to an essay (${href})`).toBe(true);
      }
    });
  }
});
