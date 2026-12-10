/**
 * GLSL minification for the shaders embedded in the reading room's scene (ADR 0014), at build time.
 *
 * The shaders live in the scene module as template literals marked `/* glsl *\/`, written to be read: indented,
 * with spaces round every operator. A JavaScript minifier leaves a template literal as it is, so they reached the
 * browser that way, and the scene's chunk has a budget (scripts/lib/budgets.ts). This stage removes what the GLSL
 * compiler ignores and keeps everything it reads:
 *
 *   - comments go, read as GLSL ES 3.00 §3.4 reads them (GLSL has no string literals, so `//` and `/*` always
 *     open one): a comment on one line is a space, one across lines keeps a line break;
 *   - whitespace between two tokens is dropped, except where dropping it would join them into another token:
 *     two word characters (`float x`), or two characters that make an operator of two (`a - -b` must not
 *     become the decrement in `a--b`, nor `a < =b` the comparison `a<=b`); there it becomes one space;
 *   - a preprocessor directive (`#ifdef`, `#endif`…) keeps a line of its own, as the preprocessor requires (§3.4:
 *     `#` is the first character of its line, and the directive ends with the line).
 *
 * Law (tests/unit/adapters/glsl.test.ts): the minified source has the same tokens, in the same order, as the
 * source, with the same directive lines. Placeholders `${…}` are JavaScript, not GLSL: they are kept as written,
 * with a space or a line break on either side where the source had one, so a placeholder never fuses with the
 * code beside it nor leaves the directive it belongs to.
 */

const WORD = /[A-Za-z0-9_.]/;

/** The operators of two characters in GLSL ES 3.00 (§5.1), and the openers of a comment. */
const PAIRS = new Set([
  ...['++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '<=', '>=', '==', '!='],
  ...['&&', '||', '^^', '//', '/*'],
]);

/** Whether two characters, written side by side, would read as one token where the source had them apart. */
const fuses = (a: string, b: string): boolean => (WORD.test(a) && WORD.test(b)) || PAIRS.has(a + b);

/** A comment, the first to open: `/*` up to the first `*\/`, or `//` up to the end of the line. */
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

/** The source without comments, read as §3.4 reads them: one line, a space; across lines, a line break. */
const uncomment = (source: string): string =>
  source.replace(COMMENT, (comment) => (comment.startsWith('//') ? '' : comment.includes('\n') ? '\n' : ' '));

/** Minified GLSL source (no placeholders): comments out, whitespace only where a token needs it, directives on their lines. */
export const minifyGlsl = (source: string): string => {
  let out = '';
  let gap = false;
  // The output ends with a directive whose line is still open: the next token starts a new line. A directive
  // that ends the source leaves its line open, so a placeholder after it stays on it (minifyTemplate).
  let open = false;
  for (const line of uncomment(source).split('\n')) {
    const text = line.trim();
    if (text.startsWith('#')) {
      out += `${out === '' ? '' : '\n'}${text.replace(/\s+/g, ' ')}`;
      open = true;
      continue;
    }
    for (const ch of text) {
      if (/\s/.test(ch)) {
        gap = true;
        continue;
      }
      if (open) out += '\n';
      else if (gap && fuses(out.at(-1) ?? '', ch)) out += ' ';
      out += ch;
      open = false;
      gap = false;
    }
    gap = true;
  }
  return out;
};

/** The whitespace kept where a placeholder meets the code: a line break if there was one, else one space. */
const edge = (space: string): string => (space.includes('\n') ? '\n' : space === '' ? '' : ' ');

/** A placeholder this stage can step over: no braces and no template inside. */
const PLACEHOLDER = /(\$\{[^{}`]*\})/;
const PLACEHOLDERS = new RegExp(PLACEHOLDER.source, 'g');

/** What a placeholder is read as while the body is read as GLSL: a character GLSL never has. */
const MARK = '\u0000';

/**
 * Whether every placeholder of a body sits where this stage can step over it: a plain one, in code — not inside
 * a comment (minified, it would come out of it) nor on a directive's line (minified apart, the line would close
 * before it).
 */
const steppable = (body: string): boolean => {
  if (body.replace(PLACEHOLDERS, '').includes('${')) return false;
  const read = uncomment(body.replace(PLACEHOLDERS, MARK));
  const inCode = read.split(MARK).length - 1 === (body.match(PLACEHOLDERS) ?? []).length;
  return inCode && !read.split('\n').some((line) => line.trim().startsWith('#') && line.includes(MARK));
};

/**
 * The body of a template literal, its GLSL minified around the `${…}` placeholders, which are kept as written;
 * a body with a placeholder this stage cannot step over is left as it is.
 */
export const minifyTemplate = (body: string): string =>
  steppable(body)
    ? body
        .split(PLACEHOLDER)
        .map((part, i) => {
          if (i % 2 === 1) return part;
          // Comments first: one at the edge of a part is whitespace there (no comment holds a placeholder).
          const glsl = uncomment(part);
          const core = glsl.trim();
          if (core === '') return edge(glsl);
          const lead = /^\s*/.exec(glsl)?.[0] ?? '';
          const trail = /\s*$/.exec(glsl)?.[0] ?? '';
          return `${edge(lead)}${minifyGlsl(core)}${edge(trail)}`;
        })
        .join('')
    : body;

/** A literal `/* glsl *\/ \`…\``; the body stops at the first backtick or backslash (an escape is not handled). */
const LITERAL = /\/\* glsl \*\/ `([^`\\]*)`/g;

/** A module's source with the body of every GLSL literal minified; a literal this stage cannot read is left as it is. */
export const minifyGlslLiterals = (code: string): string =>
  code.replace(LITERAL, (_, body: string) => `/* glsl */ \`${minifyTemplate(body)}\``);

/** The Vite plugin: applies minifyGlslLiterals to the scene modules (src/islands/scenes/), in builds only. */
export const glslMinify = () =>
  ({
    name: 'ft:glsl-minify',
    apply: 'build',
    enforce: 'pre',
    transform(code: string, id: string): string | null {
      const scene = id.replaceAll('\\', '/').includes('/src/islands/scenes/');
      return scene && code.includes('/* glsl */') ? minifyGlslLiterals(code) : null;
    },
  }) as const;
