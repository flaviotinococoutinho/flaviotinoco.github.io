/**
 * The plate of the bridge (src/core/chrome/plate.ts; docs/planos/2026-11-30-direcao-de-arte.md): the strata as the
 * construction of one tetrahedron, drawn on the home page and as the emblem of each stratum page.
 *
 *   frames   frame k of the home page builds k + 1 vertices and leaves the rest as construction lines; only the
 *            last is a solid (faces, one hidden edge);
 *   turn     with motion, the frames turn with the page (scroll-linked, reversible); with reduced motion they stay
 *            as built, and nothing is redrawn;
 *   emblem   each stratum page shows its own frame, as seen above its step on the home page.
 */
import type { Page } from '@playwright/test';
import { expect, settle, test } from './support/fixtures.ts';

const HOMES = ['pt/', 'en/'] as const;

const frames = (page: Page) =>
  page.locator('ft-bridge-plate [data-frame]').evaluateAll((groups) =>
    groups.map((g) => ({
      built: g.querySelectorAll('circle.plate__vertex, circle.plate__vertex--hidden').length,
      ghosts: g.querySelectorAll('circle.plate__ghost').length,
      faces: g.querySelectorAll('path.plate__face').length,
      hidden: g.querySelectorAll('path.plate__edge--hidden').length,
      drawing: [...g.querySelectorAll('path')].map((p) => p.getAttribute('d')).join(' '),
    })),
  );

/**
 * Puts the bridge's top at a given height of the viewport (0 = the top of the screen), at once (the page scrolls
 * smoothly where motion is allowed), and waits two frames for the element to redraw.
 */
const placeBridge = async (page: Page, at: number): Promise<void> => {
  await page.evaluate((y) => {
    const el = document.querySelector('ft-bridge-plate');
    if (el === null) throw new Error('no bridge');
    const top = window.scrollY + el.getBoundingClientRect().top - y * window.innerHeight;
    window.scrollTo({ top, behavior: 'instant' });
  }, at);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};

test.describe('the bridge of the home page', () => {
  for (const path of HOMES) {
    test(`/${path} — four frames of one construction, the last a solid`, async ({ page }) => {
      await page.goto(path);
      await settle(page);
      await expect(page.locator('ft-bridge-plate')).toHaveAttribute('role', 'img');
      await expect(page.locator('ft-bridge-plate')).toHaveAttribute('aria-label', /.{40,}/);
      const built = await frames(page);
      expect(built.map((f) => f.built)).toEqual([1, 2, 3, 4]);
      expect(built.map((f) => f.ghosts)).toEqual([3, 2, 1, 0]);
      expect(built.map((f) => f.faces)).toEqual([0, 0, 1, 2]);
      expect(built.map((f) => f.hidden)).toEqual([0, 0, 0, 1]);
    });
  }

  test('with motion, the frames turn as the page scrolls, and back', async ({ page }) => {
    await page.goto('pt/');
    await settle(page);
    await placeBridge(page, 0.7);
    // The element loads as the bridge nears the screen, and turns the frames to where the page is at once.
    await page.waitForFunction(() => customElements.get('ft-bridge-plate') !== undefined);
    await placeBridge(page, 0.7);
    const low = (await frames(page))[3]?.drawing;
    expect(low).toBeTruthy();
    await placeBridge(page, 0.1);
    await expect.poll(async () => (await frames(page))[3]?.drawing).not.toBe(low);
    await placeBridge(page, 0.7);
    await expect.poll(async () => (await frames(page))[3]?.drawing).toBe(low);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the frames stay as they were built', async ({ page }) => {
      await page.goto('pt/');
      await settle(page);
      const built = await frames(page);
      for (const at of [0.8, 0.4, 0]) {
        await placeBridge(page, at);
        await page.waitForTimeout(150);
        expect(await frames(page)).toEqual(built);
      }
    });
  });
});

test.describe('the emblem of a stratum', () => {
  for (const [path, k] of [
    ['pt/estratos/filosofia/', 0],
    ['pt/estratos/teoria/', 1],
    ['en/strata/formal/', 2],
    ['en/strata/value/', 3],
  ] as const) {
    test(`/${path} — its own frame of the bridge`, async ({ page }) => {
      await page.goto(path);
      await settle(page);
      const plate = page.locator('svg.stratum-plate');
      await expect(plate).toHaveAttribute('aria-hidden', 'true');
      await expect(plate.locator('circle.plate__vertex, circle.plate__vertex--hidden')).toHaveCount(k + 1);
      await expect(plate.locator('circle.plate__ghost')).toHaveCount(3 - k);
      // Named in words beside it: the glyph and the colour never carry the stratum alone.
      await expect(page.locator('.stratum-head__position')).toContainText(/\d/);
    });
  }
});
