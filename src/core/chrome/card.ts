/**
 * Share cards — the 1200 × 630 image a link to the site shows when it is pasted into a chat or a social
 * network (Open Graph `og:image`; X `summary_large_image`). Pure: this module only describes the card as
 * a tree of boxes and texts; the shell (src/adapters/astro/card.ts) hands the tree to satori, which lays
 * it out with the card fonts, and to resvg, which rasterises it.
 *
 * What a card says, in reading order: the stratum (its simplex glyph and its name, never colour alone) and
 * the form of the work; the title; the description; the site and the work's disciplines. Beside the words,
 * the picture: an essay draws the plate of the bridge (src/core/chrome/plate.ts) — the tetrahedron of the
 * strata built up to the essay's stratum, inside the construction lines of the rest, turned by a view of its
 * own (the same in every language) so the cards read as one series of the same object; a lab draws its own
 * thumbnail (src/core/labs/thumbnails.ts); the site card draws the finished solid. The platforms print the
 * page's title and description beside the image, so the picture carries what text cannot: what the work is
 * part of. Long texts are cut at a word with an ellipsis, so a card never overflows whatever the title.
 */
import { absurd } from '../algebra/match.ts';
import { localeCodec, type Locale } from '../domain/locale.ts';
import type { SimplexDimension, Stratum } from '../domain/strata.ts';
import type { Thumbnail } from '../labs/thumbnails.ts';
import { extent, plate, viewOf, type View } from './plate.ts';
import { simplexOf } from './room.ts';

export const CARD = { width: 1200, height: 630 } as const;

/** Characters a card shows of each text (at the sizes below, at most four lines of title and three of description). */
export const TITLE_MAX = 90;
export const DESCRIPTION_MAX = 120;
/** Side of the picture beside the words, px. */
export const ART = 360;
/** Characters of the footer's list of disciplines, beside the site's name. */
export const DISCIPLINES_MAX = 76;

export const CARD_KINDS = ['essay', 'lab', 'site'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

/** Public path of a card, relative to the site base: `<lang>/card/<kind>/<slug>.png`. */
export const cardPath = (locale: Locale, kind: CardKind, slug: string): string =>
  `${localeCodec.encode(locale)}/card/${kind}/${slug}.png`;

export interface CardPalette {
  readonly paper: string;
  readonly ink: string;
  readonly inkMuted: string;
  readonly inkSubtle: string;
  readonly rule: string;
  readonly ruleStrong: string;
  readonly strata: Readonly<Record<Stratum, string>>;
}

export interface CardInput {
  readonly kind: CardKind;
  readonly title: string;
  readonly description: string;
  readonly siteName: string;
  /** "Ensaio", "Laboratório"; null for the site card. */
  readonly form: string | null;
  readonly stratum: Stratum | null;
  /** The stratum's name, beside its glyph. */
  readonly stratumLabel: string | null;
  /** What turns the plate: the work's translation key, so both languages show the same view. */
  readonly seed: string;
  readonly disciplines: readonly string[];
  readonly thumbnail: Thumbnail | null;
  /** The site card shows the whole bridge instead: each stratum's glyph and name, in order. */
  readonly bridge: readonly { readonly stratum: Stratum; readonly label: string }[];
}

/** A node of the tree satori lays out (the shape of a React element, without React). */
export interface CardNode {
  readonly type: 'div' | 'img';
  readonly props: {
    readonly style?: Readonly<Record<string, string | number>>;
    readonly src?: string;
    readonly width?: number;
    readonly height?: number;
    readonly children?: string | readonly CardNode[];
  };
}

/**
 * The text cut to at most `max` characters, at the last word boundary, with an ellipsis; whitespace runs
 * collapsed. Total: an empty or short text is returned as it is.
 */
export const truncate = (text: string, max: number): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, Math.max(1, max - 1));
  const space = cut.lastIndexOf(' ');
  const head = (space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/u, '');
  return `${head}…`;
};

/** Where a clause ends: punctuation, a dash, or a coordinating conjunction (Portuguese and English). */
const CLAUSE_ENDS = [', ', '; ', ': ', ' — ', ' e ', ' ou ', ' and ', ' or '] as const;

/**
 * The text cut, if it must be, where a clause ends past the middle of the room (before a comma, a semicolon, a
 * colon, a dash or a coordinating conjunction), with an ellipsis; at a word otherwise (truncate). A sentence that
 * stops at a clause reads as a sentence; one that stops at "quando uma…" reads as a mistake.
 */
export const clause = (text: string, max: number): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const room = clean.slice(0, Math.max(1, max - 1));
  const end = Math.max(...CLAUSE_ENDS.map((mark) => room.lastIndexOf(mark)));
  return end > max / 2 ? `${room.slice(0, end).replace(/[\s,.;:–—-]+$/u, '')}…` : truncate(clean, max);
};

/** As many items as fit in `max` characters, joined by `separator`; whole items only, never a cut word. */
export const joinUpTo = (items: readonly string[], separator: string, max: number): string => {
  let shown = items[0] ?? '';
  for (const item of items.slice(1)) {
    const next = `${shown}${separator}${item}`;
    if (next.length > max) break;
    shown = next;
  }
  return shown;
};

/** The simplex of a stratum as a standalone SVG (the glyphs of src/components/Glyphs.astro). */
export const glyphSvg = (stratum: Stratum, color: string): string => {
  const dot = (x: number, y: number, r: number): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const line = (d: string, width = 1.6, dash = ''): string =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash === '' ? '' : ` stroke-dasharray="${dash}"`}/>`;
  const body = ((): string => {
    const k = simplexOf(stratum);
    switch (k) {
      case 0:
        return dot(12, 12, 3.2);
      case 1:
        return line('M5 17 19 7') + dot(5, 17, 2.2) + dot(19, 7, 2.2);
      case 2:
        return line('M12 4.5 20 18.5H4Z') + dot(12, 4.5, 2) + dot(20, 18.5, 2) + dot(4, 18.5, 2);
      case 3:
        return (
          line('M12 3.5 20.5 17 13.5 20.5 3.5 16Z M12 3.5 13.5 20.5') +
          line('M3.5 16 20.5 17', 1.1, '1.6 1.8') +
          dot(12, 3.5, 1.8) +
          dot(20.5, 17, 1.8) +
          dot(13.5, 20.5, 1.8) +
          dot(3.5, 16, 1.8)
        );
      default:
        return absurd(k);
    }
  })();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">${body}</svg>`;
};

const n = (x: number): string => String(Number(x.toFixed(2)));

/**
 * A lab thumbnail as a standalone SVG `width` px wide, with the stroke and fill of each role (labs.css,
 * .lab-thumb__*). Line weights are given in px of the card and divided by the drawing's scale, so a thumbnail
 * drawn large keeps the weight of the rest of the card instead of thickening with it.
 */
export const thumbnailSvg = (t: Thumbnail, accent: string, palette: CardPalette, width = ART): string => {
  const scale = width / t.width;
  const px = (weight: number): string => n(weight / scale);
  const paint = (role: Thumbnail['shapes'][number]['role']): string => {
    switch (role) {
      case 'axis':
        return `fill="none" stroke="${palette.ruleStrong}" stroke-width="${px(1.5)}"`;
      case 'reference':
        return `fill="none" stroke="${palette.inkMuted}" stroke-width="${px(1.5)}" stroke-dasharray="${px(7)} ${px(5)}"`;
      case 'curve':
        return `fill="none" stroke="${accent}" stroke-width="${px(3)}" stroke-linecap="round" stroke-linejoin="round"`;
      case 'accent':
        return `fill="none" stroke="${palette.ink}" stroke-width="${px(2)}" stroke-linecap="round" stroke-linejoin="round"`;
      case 'bars':
      case 'points':
        return `fill="${accent}" stroke="none"`;
      default:
        return absurd(role);
    }
  };
  const paths = t.shapes.map((s) => `<path d="${s.d}" ${paint(s.role)}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t.width} ${t.height}" width="${width}" height="${n((width * t.height) / t.width)}">${paths}</svg>`;
};

/**
 * The plate of the bridge (src/core/chrome/plate.ts) as a standalone SVG `size` px square: the tetrahedron built
 * up to dimension k, seen from `view`, fitted in the square. The same marks as the site's CSS draws
 * (src/styles/components/plate.css), with the card's palette and weights in px of the card.
 */
export const plateSvg = (k: SimplexDimension, view: View, palette: CardPalette, size = ART): string => {
  const [left, top, right, bottom] = extent(view);
  const edge = (size * 0.84) / Math.max(right - left, bottom - top);
  const marks = plate(k, view, {
    cx: size / 2 - (edge * (left + right)) / 2,
    cy: size / 2 - (edge * (top + bottom)) / 2,
    edge,
    decimals: 1,
  });
  const colour = (s: Stratum | null): string => (s === null ? palette.ruleStrong : palette.strata[s]);
  const body = marks
    .map((m) => {
      switch (m.role) {
        case 'ghost-edge':
          return `<path d="${m.d}" fill="none" stroke="${palette.ruleStrong}" stroke-width="1.5" stroke-dasharray="3 6" stroke-linecap="round"/>`;
        case 'face':
          return `<path d="${m.d}" fill="${colour(m.stratum)}" fill-opacity="${['0.1', '0.18', '0.26'][m.shade] ?? '0.1'}"/>`;
        case 'hidden-edge':
          return `<path d="${m.d}" fill="none" stroke="${colour(m.stratum)}" stroke-width="2.25" stroke-dasharray="8 7" stroke-linecap="round"/>`;
        case 'edge':
          return `<path d="${m.d}" fill="none" stroke="${colour(m.stratum)}" stroke-width="3" stroke-linecap="round"/>`;
        case 'ghost-vertex':
          return `<circle cx="${n(m.x)}" cy="${n(m.y)}" r="5" fill="${palette.paper}" stroke="${palette.ruleStrong}" stroke-width="1.5"/>`;
        case 'hidden-vertex':
          return `<circle cx="${n(m.x)}" cy="${n(m.y)}" r="6" fill="${palette.paper}" stroke="${colour(m.stratum)}" stroke-width="2"/>`;
        case 'vertex':
          return `<circle cx="${n(m.x)}" cy="${n(m.y)}" r="10" fill="${colour(m.stratum)}" stroke="${palette.paper}" stroke-width="4"/>`;
        default:
          return absurd(m);
      }
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${body}</svg>`;
};

/** The size of the title, px: as large as its length lets it be in four lines beside the picture. */
export const titleSize = (title: string): number => (title.length <= 36 ? 64 : title.length <= 64 ? 56 : 48);

export const svgDataUri = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg)}`;

const text = (content: string, style: Readonly<Record<string, string | number>>): CardNode => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children: content },
});

const box = (style: Readonly<Record<string, string | number>>, children: readonly CardNode[]): CardNode => ({
  type: 'div',
  props: { style: { display: 'flex', ...style }, children },
});

/** The card as a tree of boxes: fonts are named "Literata" (titles) and "Atkinson" (the rest). */
export const cardTree = (input: CardInput, palette: CardPalette): CardNode => {
  const accent = input.stratum === null ? palette.ink : palette.strata[input.stratum];
  const kicker: CardNode[] = [];
  if (input.stratum !== null) {
    kicker.push({
      type: 'img',
      props: { src: svgDataUri(glyphSvg(input.stratum, accent)), width: 44, height: 44 },
    });
  }
  if (input.stratumLabel !== null && input.stratumLabel !== '') {
    kicker.push(text(input.stratumLabel, { color: palette.inkMuted }));
  }
  for (const { stratum, label } of input.bridge) {
    kicker.push(
      box({ alignItems: 'center', gap: 10, marginRight: 18 }, [
        { type: 'img', props: { src: svgDataUri(glyphSvg(stratum, palette.strata[stratum])), width: 40, height: 40 } },
        text(label, { color: palette.inkMuted }),
      ]),
    );
  }
  if (input.form !== null) kicker.push(text(input.form, { marginLeft: 'auto', color: palette.inkMuted }));

  const title = truncate(input.title, TITLE_MAX);
  const size = titleSize(title);
  const words: CardNode[] = [
    text(title, {
      fontFamily: 'Literata',
      fontSize: size,
      lineHeight: 1.1,
      color: palette.ink,
      letterSpacing: size >= 56 ? -0.75 : -0.5,
    }),
  ];
  // The site's description is a list too long for the card; the platforms print it beside the image anyway.
  if (input.kind !== 'site') {
    words.push(
      text(clause(input.description, DESCRIPTION_MAX), { fontSize: 26, lineHeight: 1.4, color: palette.inkMuted }),
    );
  }

  const art: CardNode =
    input.thumbnail !== null
      ? box({ flexShrink: 0, padding: 14, border: `2px solid ${palette.rule}`, borderRadius: 4 }, [
          {
            type: 'img',
            props: {
              src: svgDataUri(thumbnailSvg(input.thumbnail, accent, palette, ART - 32)),
              width: ART - 32,
              height: Math.round(((ART - 32) * input.thumbnail.height) / input.thumbnail.width),
            },
          },
        ])
      : {
          type: 'img',
          props: {
            src: svgDataUri(
              plateSvg(input.stratum === null ? 3 : simplexOf(input.stratum), viewOf(input.seed), palette),
            ),
            width: ART,
            height: ART,
          },
        };

  const middle = box({ flexGrow: 1, gap: 40, alignItems: 'center' }, [
    box({ flexDirection: 'column', flexGrow: 1, flexShrink: 1, gap: 22 }, words),
    box({ flexShrink: 0, width: ART, justifyContent: 'center' }, [art]),
  ]);

  const footer = box({ alignItems: 'baseline', gap: 24, paddingTop: 22, borderTop: `2px solid ${palette.rule}` }, [
    text(input.siteName, { fontFamily: 'Literata', fontSize: 34, color: palette.ink }),
    text(joinUpTo(input.disciplines, '  ·  ', DISCIPLINES_MAX), { fontSize: 22, color: palette.inkSubtle }),
  ]);

  return box(
    {
      width: CARD.width,
      height: CARD.height,
      backgroundColor: palette.paper,
      fontFamily: 'Atkinson',
      fontSize: 26,
    },
    [
      // The stratum's band: its glyph and name are in the kicker, so the colour is never alone.
      box({ width: 14, height: CARD.height, backgroundColor: accent }, []),
      box({ flexDirection: 'column', flexGrow: 1, padding: '48px 64px 46px 60px', gap: 24 }, [
        box({ alignItems: 'center', gap: 16, minHeight: 44 }, kicker),
        middle,
        footer,
      ]),
    ],
  );
};
