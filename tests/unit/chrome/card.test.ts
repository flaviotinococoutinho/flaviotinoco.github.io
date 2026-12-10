/**
 * Share cards (src/core/chrome/card.ts) and the OKLCH ↔ sRGB conversions they and the reading room use
 * (src/core/design/oklch.ts), with colorjs.io as the reference: the inverse, the gamut test, the gamut mapping.
 */
import Color from 'colorjs.io';
import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import {
  ART,
  CARD,
  DESCRIPTION_MAX,
  TITLE_MAX,
  cardPath,
  cardTree,
  clause,
  glyphSvg,
  joinUpTo,
  plateSvg,
  thumbnailSvg,
  titleSize,
  truncate,
  type CardInput,
  type CardNode,
  type CardPalette,
} from '../../../src/core/chrome/card.ts';
import { viewOf } from '../../../src/core/chrome/plate.ts';
import { hexOf, inSrgb, oklchToSrgb, srgbToOklch, toGamut } from '../../../src/core/design/oklch.ts';
import { STRATA } from '../../../src/core/domain/strata.ts';
import { thumbnail } from '../../../src/core/labs/thumbnails.ts';

const palette: CardPalette = {
  paper: '#f9f6f2',
  ink: '#2b2622',
  inkMuted: '#4a443e',
  inkSubtle: '#6a645e',
  rule: '#d8d2ca',
  ruleStrong: '#8a847e',
  strata: { philosophy: '#22306b', theory: '#1d4f6e', formal: '#126e5f', value: '#b5482f' },
};

const input = (over: Partial<CardInput> = {}): CardInput => ({
  kind: 'essay',
  title: 'O pipeline não cria informação',
  description: 'Um pipeline de ETL lido como cadeia de Markov.',
  siteName: 'Flávio Tinoco',
  form: 'Ensaio',
  stratum: 'formal',
  stratumLabel: 'Formal',
  seed: 'pipeline-etl',
  disciplines: ['Engenharia de dados e ETL', 'Teoria da informação'],
  thumbnail: null,
  bridge: [],
  ...over,
});

/** Every string the card shows, in document order. */
const texts = (node: CardNode): readonly string[] =>
  typeof node.props.children === 'string'
    ? [node.props.children]
    : (node.props.children ?? []).flatMap((child) => texts(child));

const images = (node: CardNode): readonly CardNode[] =>
  node.type === 'img'
    ? [node]
    : typeof node.props.children === 'string'
      ? []
      : (node.props.children ?? []).flatMap(images);

describe('OKLCH → sRGB', () => {
  test.prop([
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.double({ min: 0, max: 0.12, noNaN: true }),
    fc.double({ min: 0, max: 359.99, noNaN: true }),
  ])('agrees with colorjs.io within one 8-bit step wherever the colour is in gamut', (l, c, h) => {
    const reference = new Color('oklch', [l, c, h]);
    fc.pre(reference.inGamut('srgb'));
    const [r, g, b] = oklchToSrgb([l, c, h]);
    const [er = 0, eg = 0, eb = 0] = reference.to('srgb').coords.map((x) => x ?? 0);
    expect(Math.abs(r - er)).toBeLessThan(1 / 255);
    expect(Math.abs(g - eg)).toBeLessThan(1 / 255);
    expect(Math.abs(b - eb)).toBeLessThan(1 / 255);
  });

  it('maps the extremes to black and white', () => {
    expect(hexOf([0, 0, 0])).toBe('#000000');
    expect(hexOf([1, 0, 0])).toBe('#ffffff');
  });

  test.prop([
    fc.double({ min: 0, max: 1, noNaN: true }),
    fc.double({ min: 0, max: 0.4, noNaN: true }),
    fc.double({ min: 0, max: 359.99, noNaN: true }),
  ])('always gives a well-formed hex colour, clamping what is out of gamut', (l, c, h) => {
    expect(hexOf([l, c, h])).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('sRGB → OKLCH, and the sRGB gamut', () => {
  const unit = fc.double({ min: 0, max: 1, noNaN: true });
  /** The angle between two hues, in degrees. */
  const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

  test.prop([unit, unit, unit])('agrees with colorjs.io', (r, g, b) => {
    const [l, c, h] = srgbToOklch([r, g, b]);
    const [el = 0, ec = 0, eh = 0] = new Color('srgb', [r, g, b]).to('oklch').coords.map((x) => x ?? 0);
    expect(Math.abs(l - el)).toBeLessThan(1e-4);
    expect(Math.abs(c - ec)).toBeLessThan(1e-4);
    if (ec > 0.02) expect(turn(h, eh)).toBeLessThan(0.1);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(360);
  });

  test.prop([unit, unit, unit])('is undone by oklchToSrgb', (r, g, b) => {
    const back = oklchToSrgb(srgbToOklch([r, g, b]));
    // The matrices of oklchToSrgb are computed from those of srgbToOklch, so what is left is the sRGB transfer
    // function's own seam: its two pieces meet only to 3 × 10⁻⁸ at 0.04045 (IEC 61966-2-1).
    [r, g, b].forEach((x, i) => expect(Math.abs((back[i] ?? Number.NaN) - x)).toBeLessThan(1e-7));
  });

  const oklch = fc.tuple(
    fc.double({ min: -0.2, max: 1.2, noNaN: true }),
    fc.double({ min: 0, max: 0.5, noNaN: true }),
    fc.double({ min: 0, max: 359.99, noNaN: true }),
  );

  test.prop([oklch])('inSrgb agrees with colorjs.io wherever the colour is not on the boundary', ([l, c, h]) => {
    const linear = new Color('oklch', [l, c, h]).to('srgb-linear').coords.map((x) => x ?? Number.NaN);
    fc.pre(linear.every((x) => Math.abs(x) > 1e-4 && Math.abs(x - 1) > 1e-4));
    expect(inSrgb([l, c, h])).toBe(linear.every((x) => x >= 0 && x <= 1));
  });

  test.prop([oklch])(
    'toGamut lands in the gamut at the same lightness (clamped) and hue, with no more chroma',
    ([l, c, h]) => {
      const [gl, gc, gh] = toGamut([l, c, h]);
      expect(inSrgb([gl, gc, gh])).toBe(true);
      expect(gl).toBe(Math.min(1, Math.max(0, l)));
      expect(gh).toBe(h);
      expect(gc).toBeLessThanOrEqual(c);
    },
  );

  test.prop([oklch])(
    'toGamut keeps a colour in the gamut, and otherwise all the chroma the gamut allows',
    ([l, c, h]) => {
      const lightness = Math.min(1, Math.max(0, l));
      const [, gc] = toGamut([l, c, h]);
      if (inSrgb([lightness, c, h])) expect(gc).toBe(c);
      // Where the gamut is not a sliver (very dark or very light), a thousandth more chroma leaves it.
      else if (lightness > 0.1 && lightness < 0.95) expect(inSrgb([lightness, gc + 1e-3, h])).toBe(false);
    },
  );
});

describe('truncate', () => {
  test.prop([fc.string(), fc.integer({ min: 2, max: 200 })])('never exceeds the limit', (s, max) => {
    expect(truncate(s, max).length).toBeLessThanOrEqual(max);
  });

  test.prop([fc.string({ maxLength: 40 })])('leaves a short text as it is (whitespace collapsed)', (s) => {
    expect(truncate(s, 200)).toBe(s.replace(/\s+/g, ' ').trim());
  });

  it('cuts at a word and marks the cut', () => {
    expect(truncate('Quanto custa uma decisão de engenharia', 20)).toBe('Quanto custa uma…');
  });
});

describe('clause', () => {
  test.prop([fc.string(), fc.integer({ min: 2, max: 200 })])('never exceeds the limit', (s, max) => {
    expect(clause(s, max).length).toBeLessThanOrEqual(max);
  });

  it('stops where a clause ends rather than in the middle of one', () => {
    const description =
      'Por que flags booleanas admitem estados impossíveis, o que um autômato finito garante no lugar delas e quando uma máquina de estados vale o custo.';
    expect(clause(description, 120)).toBe(
      'Por que flags booleanas admitem estados impossíveis, o que um autômato finito garante no lugar delas…',
    );
  });
});

describe('joinUpTo', () => {
  it('keeps whole items only', () => {
    expect(joinUpTo(['Engenharia de dados e ETL', 'Teoria da informação', 'Sistemas de informação'], ' · ', 50)).toBe(
      'Engenharia de dados e ETL · Teoria da informação',
    );
    expect(joinUpTo([], ' · ', 10)).toBe('');
  });

  test.prop([
    fc.array(fc.string({ minLength: 1, maxLength: 30 }), { maxLength: 6 }),
    fc.integer({ min: 30, max: 120 }),
  ])('is a prefix of the full list and fits whenever its first item fits', (items, max) => {
    const all = items.join(' · ');
    const shown = joinUpTo(items, ' · ', max);
    expect(all.startsWith(shown)).toBe(true);
    if ((items[0]?.length ?? 0) <= max) expect(shown.length).toBeLessThanOrEqual(max);
  });
});

describe('card tree', () => {
  it('is the size of an Open Graph image and names the stratum in words, not only by colour', () => {
    const tree = cardTree(input(), palette);
    expect(tree.props.style).toMatchObject({ width: CARD.width, height: CARD.height });
    expect(texts(tree)).toEqual(expect.arrayContaining(['Formal', 'Ensaio', 'Flávio Tinoco']));
    // The glyph of the stratum, and the plate of the bridge built up to it.
    expect(images(tree)).toHaveLength(2);
    expect(images(tree)[1]?.props).toMatchObject({ width: ART, height: ART });
  });

  test.prop([fc.string({ maxLength: 400 }), fc.string({ maxLength: 600 })])(
    'never shows more text than the card holds',
    (title, description) => {
      const shown = texts(cardTree(input({ title, description }), palette));
      expect(shown.every((s) => s.length <= Math.max(TITLE_MAX, DESCRIPTION_MAX, 80))).toBe(true);
    },
  );

  it('draws the lab thumbnail, and the whole bridge and the finished solid on the site card', () => {
    expect(images(cardTree(input({ kind: 'lab', thumbnail: thumbnail('pipeline') }), palette))).toHaveLength(2);
    const site = cardTree(
      input({
        kind: 'site',
        stratum: null,
        stratumLabel: null,
        seed: 'site',
        form: null,
        description: 'A description the platforms print beside the image.',
        bridge: STRATA.map((s) => ({ stratum: s, label: s })),
      }),
      palette,
    );
    expect(images(site)).toHaveLength(5);
    expect(texts(site)).toEqual(expect.arrayContaining([...STRATA]));
    expect(texts(site)).not.toContain('A description the platforms print beside the image.');
  });

  test.prop([fc.string({ maxLength: 200 }), fc.string({ maxLength: 200 })])(
    'the title gets smaller as it gets longer, never below 48 px',
    (a, b) => {
      const [short, long] = a.length <= b.length ? [a, b] : [b, a];
      expect(titleSize(short)).toBeGreaterThanOrEqual(titleSize(long));
      expect(titleSize(long)).toBeGreaterThanOrEqual(48);
    },
  );

  it('gives every stratum its own glyph, as standalone SVG', () => {
    const glyphs = STRATA.map((s) => glyphSvg(s, '#000'));
    expect(new Set(glyphs).size).toBe(4);
    for (const g of glyphs) expect(g).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  });

  it('puts the card under the locale segment', () => {
    expect(cardPath('pt-BR', 'essay', 'a-segunda-flag')).toBe('pt/card/essay/a-segunda-flag.png');
    expect(cardPath('en', 'site', 'index')).toBe('en/card/site/index.png');
  });
});

describe('the pictures of a card', () => {
  const colours = (svg: string): ReadonlySet<string> => new Set(svg.match(/#[0-9a-f]{6}/g) ?? []);

  it('builds the plate up to the stratum: the colours of the strata built so far, construction lines for the rest', () => {
    STRATA.forEach((stratum, k) => {
      const svg = plateSvg(k as 0 | 1 | 2 | 3, viewOf('a-work'), palette);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 360 360"/);
      const used = colours(svg);
      STRATA.forEach((s, i) => expect(used.has(palette.strata[s]), `${stratum}: ${s}`).toBe(i <= k));
      expect(svg.includes('stroke-dasharray="3 6"'), 'construction lines').toBe(k < 3);
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    });
  });

  test.prop([fc.string({ maxLength: 40 })])('one view per seed: the same work, the same picture', (seed) => {
    expect(plateSvg(2, viewOf(seed), palette)).toBe(plateSvg(2, viewOf(seed), palette));
  });

  test.prop([fc.integer({ min: 160, max: 720 })])('a thumbnail keeps its line weight whatever its size', (width) => {
    const svg = thumbnailSvg(thumbnail('fourier'), palette.strata.formal, palette, width);
    const curve = /stroke="#126e5f" stroke-width="([\d.]+)"/.exec(svg);
    expect(curve).not.toBeNull();
    // 3 px on the card, whatever the scale of the drawing (160 user units across).
    expect(Number(curve?.[1]) * (width / 160)).toBeCloseTo(3, 1);
  });
});
