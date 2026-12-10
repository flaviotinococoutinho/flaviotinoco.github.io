/**
 * GLSL minification of the scene's shaders (src/adapters/astro/glsl.ts).
 *
 * The law is checked against a reference lexer written here from GLSL ES 3.00 §3 (comments, preprocessor lines,
 * maximal munch over identifiers, numbers and operators), independent of the minifier: the minified source has
 * the same tokens, in the same order, with the same directive lines, for generated sources and for every shader
 * of the scene module.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { glslMinify, minifyGlsl, minifyGlslLiterals, minifyTemplate } from '../../../src/adapters/astro/glsl.ts';

/** One lexeme: whitespace, an identifier, a preprocessing number (C11 §6.4.8), an operator (longest first), or one character. */
const LEXEME = /\s+|[A-Za-z_]\w*|\.?\d(?:[eE][+-]|[\w.])*|<<=|>>=|\+\+|--|&&|\|\||\^\^|[-+*/%&|^<>=!]=|<<|>>|\S/gy;

/** The tokens of a GLSL source; a directive's tokens are bracketed by markers, so its line is part of the result. */
const tokens = (source: string): readonly string[] => {
  // A comment left open runs to the end of the source.
  const code = source.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/g, (c) =>
    c.startsWith('//') ? '' : c.includes('\n') ? '\n' : ' ',
  );
  const out: string[] = [];
  for (const line of code.split('\n')) {
    const directive = line.trim().startsWith('#');
    if (directive) out.push('<#');
    for (const [lexeme] of line.matchAll(LEXEME)) if (lexeme.trim() !== '') out.push(lexeme);
    if (directive) out.push('#>');
  }
  return out;
};

// No identifier starts with e: `1.0e` is not GLSL, and `1.0e +2` would read as a number once its space goes.
const IDENTIFIERS = ['a', 'b', 'x1', 'vec3', 'float', 'uWax', '_t'];
const NUMBERS = ['0', '1.0', '.5', '2.', '1e3', '1.5e-3', '0x1F', '3u', '7'];
const OPERATORS = [
  ...['+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '[', ']'],
  ...['{', '}', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '<=', '>=', '==', '!='],
  ...['&&', '||', '^^', '<<=', '>>='],
];
const SEPARATORS = ['', '', ' ', '  ', '\t', '\n', ' \n  ', ' /* c */ ', '/* a\nb */', ' // c\n'];

const token = fc.constantFrom(...IDENTIFIERS, ...NUMBERS, ...OPERATORS);

/** A line of code: tokens with separators; no separator that would open a comment the generator did not mean. */
const codeLine = fc.array(fc.tuple(token, fc.constantFrom(...SEPARATORS)), { maxLength: 12 }).map((pairs) =>
  pairs
    .map(([t, separator], i) => {
      const next = pairs[i + 1]?.[0] ?? '';
      const opens = separator === '' && t.endsWith('/') && (next.startsWith('/') || next.startsWith('*'));
      return `${t}${opens ? ' ' : separator}`;
    })
    .join(''),
);

const directiveLine = fc
  .tuple(
    fc.constantFrom('', '  ', '\t'),
    fc.constantFrom('#define', '#ifdef', '#endif', '#if', '# define'),
    fc.array(fc.constantFrom(...IDENTIFIERS, ...NUMBERS), { maxLength: 3 }),
    fc.constantFrom(' ', '  ', '\t'),
  )
  .map(([indent, name, words, gap]) => `${indent}${[name, ...words].join(gap)}`);

const source = fc
  .array(fc.oneof({ weight: 4, arbitrary: codeLine }, { weight: 1, arbitrary: directiveLine }), { maxLength: 8 })
  .map((lines) => lines.join('\n'));

/** Two characters that read as one token when written together: GLSL's operators of two, and comment openers. */
const FUSING = new Set([
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  '<=',
  '>=',
  '==',
  '!=',
  '&&',
  '||',
  '^^',
  '//',
  '/*',
]);

describe('minifyGlsl', () => {
  test.prop([source])('keeps every token, in order, and every directive line', (glsl) => {
    expect(tokens(minifyGlsl(glsl))).toEqual(tokens(glsl));
  });

  test.prop([source])('is idempotent', (glsl) => {
    const once = minifyGlsl(glsl);
    expect(minifyGlsl(once)).toBe(once);
  });

  test.prop([source])('leaves no comment and no whitespace a token does not need', (glsl) => {
    const out = minifyGlsl(glsl);
    expect(out).not.toMatch(/\/\/|\/\*|\t| {2}|^\s|\s$/);
    const lines = out.split('\n');
    lines.forEach((line, i) => {
      // A line break only closes or opens a directive's line.
      if (i > 0) expect(line.startsWith('#') || (lines[i - 1] ?? '').startsWith('#')).toBe(true);
      if (line.startsWith('#')) return;
      // A space only between two characters that would fuse: word characters (a dot among them, as it may belong
      // to a number), or the two characters of an operator or a comment opener (GLSL ES 3.00 §5.1, §3.4).
      for (let at = line.indexOf(' '); at !== -1; at = line.indexOf(' ', at + 1)) {
        const [before = '', after = ''] = [line[at - 1], line[at + 1]];
        expect((/[\w.]/.test(before) && /[\w.]/.test(after)) || FUSING.has(before + after)).toBe(true);
      }
    });
  });

  it('keeps apart what would fuse into another operator or token', () => {
    expect(minifyGlsl('a - -b + +c')).toBe('a- -b+ +c');
    expect(minifyGlsl('x < <= y; p << = 1;')).toBe('x< <=y;p<< =1;');
    expect(minifyGlsl('float x = 1.0 ;')).toBe('float x=1.0;');
    expect(minifyGlsl('a / /* c */ * b')).toBe('a/ *b');
  });

  it('gives every directive a line of its own, closed before the next token', () => {
    expect(minifyGlsl('  #ifdef USE_INSTANCING\n  vec3 s = p;\n  #endif\n  x = 1.0;')).toBe(
      '#ifdef USE_INSTANCING\nvec3 s=p;\n#endif\nx=1.0;',
    );
    expect(minifyGlsl('#define  N\t 4\nint a;')).toBe('#define N 4\nint a;');
  });

  it('reads a comment as §3.4 does: a space on one line, a line break across lines', () => {
    expect(minifyGlsl('int/**/a;')).toBe('int a;');
    expect(minifyGlsl('a; /* one\ntwo */ #endif')).toBe('a;\n#endif');
    expect(minifyGlsl('a; // #endif\nb;')).toBe('a;b;');
  });
});

describe('minifyTemplate', () => {
  /** A template body: lines of GLSL with placeholders among the tokens. */
  const body = fc
    .array(fc.tuple(source, fc.constantFrom('${A}', '${B.c(2)}', '${NOISE}'), fc.constantFrom('', ' ', '\n', ' \n ')), {
      maxLength: 4,
    })
    .map((parts) => parts.map(([glsl, placeholder, space]) => `${glsl}${space}${placeholder}${space}`).join(''));

  /** Placeholders read as one identifier each: a placeholder fused with a word beside it would show as one token. */
  const opaque = (text: string): string => text.replace(/\$\{[^}]*\}/g, '__P__');

  test.prop([body])('keeps the placeholders as written and every token around them', (template) => {
    const out = minifyTemplate(template);
    expect(out.match(/\$\{[^}]*\}/g)).toEqual(template.match(/\$\{[^}]*\}/g));
    expect(tokens(opaque(out))).toEqual(tokens(opaque(template)));
  });

  it('keeps a space or a line break where a placeholder met the code', () => {
    expect(minifyTemplate('\n#ifdef A\nfloat x = ${X} * 2.0;\n#endif\n${NOISE}\n')).toBe(
      '\n#ifdef A\nfloat x= ${X} *2.0;\n#endif\n${NOISE}\n',
    );
    expect(minifyTemplate('vec3(${A}, ${B.c(2)})')).toBe('vec3(${A}, ${B.c(2)})');
  });

  it('leaves as written a body whose placeholder it cannot step over: on a directive line, in a comment', () => {
    for (const body of [
      '#define N ${N}\nfloat x;',
      'float x; // ${A}\n',
      'a /* ${A}\n */ b',
      'float x = ${f({ a: 1 })};',
    ]) {
      expect(minifyTemplate(body)).toBe(body);
    }
  });
});

describe('minifyGlslLiterals', () => {
  it('minifies the body of a marked literal and leaves the rest of the module alone', () => {
    const module = 'const A = /* glsl */ `\nfloat x = 1.0;\n`;\nconst b = `float  y`;';
    expect(minifyGlslLiterals(module)).toBe('const A = /* glsl */ `\nfloat x=1.0;\n`;\nconst b = `float  y`;');
  });

  it('leaves a literal it cannot step over as it is: a placeholder with braces, an escape', () => {
    const braces = 'const A = /* glsl */ `float x = ${f({ y: 1 })};`;';
    const escape = 'const A = /* glsl */ `float x = 1.0; \\n`;';
    expect(minifyGlslLiterals(braces)).toBe(braces);
    expect(minifyGlslLiterals(escape)).toBe(escape);
  });

  describe('on the scene module', () => {
    const path = new URL('../../../src/islands/scenes/reading-room.ts', import.meta.url);
    const module = readFileSync(path, 'utf8');
    const literals = [...module.matchAll(/\/\* glsl \*\/ `([^`]*)`/g)].map((m) => m[1] ?? '');
    const opaque = (text: string): string => text.replace(/\$\{[^}]*\}/g, '__P__');

    it('finds every shader literal and can step over all of their placeholders', () => {
      expect(literals.length).toBe(module.split('/* glsl */').length - 1);
      for (const literal of literals) expect(literal.replace(/\$\{[^{}`]*\}/g, '')).not.toContain('${');
    });

    it('keeps the tokens and directive lines of every shader', () => {
      for (const literal of literals) expect(tokens(opaque(minifyTemplate(literal)))).toEqual(tokens(opaque(literal)));
    });

    it('changes nothing outside the shader literals, and makes them shorter', () => {
      const out = minifyGlslLiterals(module);
      const outside = (code: string): string => code.replace(/\/\* glsl \*\/ `[^`]*`/g, '/* glsl */ ``');
      expect(outside(out)).toBe(outside(module));
      expect(out.length).toBeLessThan(module.length);
    });
  });
});

describe('glslMinify', () => {
  const plugin = glslMinify();
  const code = 'export const A = /* glsl */ `\nfloat x = 1.0;\n`;';

  it('transforms the scene modules, in builds only, before the TypeScript stage', () => {
    expect(plugin.apply).toBe('build');
    expect(plugin.enforce).toBe('pre');
    expect(plugin.transform(code, '/repo/src/islands/scenes/reading-room.ts')).toBe(
      'export const A = /* glsl */ `\nfloat x=1.0;\n`;',
    );
    expect(plugin.transform(code, 'C:\\repo\\src\\islands\\scenes\\reading-room.ts')).not.toBeNull();
  });

  it('leaves every other module alone', () => {
    expect(plugin.transform(code, '/repo/src/islands/elements/ft-reading-room.ts')).toBeNull();
    expect(plugin.transform('export const a = 1;', '/repo/src/islands/scenes/other.ts')).toBeNull();
  });
});
