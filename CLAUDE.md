# CLAUDE.md

Bilingual (pt-BR / en) static knowledge site — essays, interactive labs and a SKOS ontology arranged as a bridge
of four strata (philosophy → theory → formal → value). Astro 7, pure Markdown content, WebAssembly kernels,
deployed to GitHub Pages as a project site under `/flaviotinoco.github.io/`.

## Architecture (normative: [docs/arquitetura.md](docs/arquitetura.md); decisions: [docs/adr/](docs/adr/); requirements: [docs/requisitos-nao-funcionais.md](docs/requisitos-nao-funcionais.md))

- `src/core/**` — functional core: pure, deterministic, total TypeScript. Business rules live here only.
- `src/adapters/unified/` — one remark/rehype stage per file; order and contracts in `pipeline.ts`.
- `src/adapters/astro/`, `src/adapters/wasm/` — glue to Astro (i18n, content queries, fonts) and to the kernels.
- `src/islands/` — `registry.ts` (the only global script) lazy-loads `elements/ft-*.ts` custom elements, and
  every file there is one; helper modules that are not elements (`lab-kit.ts`, the preference and sound stores)
  sit at the root, outside that glob. `scenes/` holds what an element imports on demand after deciding to use it
  (the three.js reading room and the room's Web Audio sound, ADR 0014).
- `src/views/` compose pages; `src/components/` are stateless; `src/pages/` only dispatch routes and serve the
  per-locale endpoints (RSS, `palette.json`, `preferences.json`: chrome content fetched on demand, ADR 0009;
  `card/<kind>/<slug>.png`: the share cards, described by `src/core/chrome/card.ts`, rendered by satori + resvg).
- `src/content/{essays,labs,strata,pages}/{pt,en}/*.md` + `concepts/*.json` + `formulas/*.json` — data, never code.
- Formulas: every `$$` block of the content carries `\label{eq:…}` and is bound by that label to a formula of
  `src/content/formulas/` (version in words; ADR 0011, [docs/guia-latex.md](docs/guia-latex.md) §1.2); a missing
  formula fails the build and the guardrail test.
- `src/core/design/tokens.json` (W3C DTCG) → generated `src/styles/tokens.css`; component CSS in `src/styles/components/`.
- `src/core/i18n/` — bijective route codec and message catalogs (`defineMessages`, key parity type-checked).
- `wasm/` — Rust kernels (no wasm-bindgen, no imports) built into `src/wasm/` by `scripts/build-wasm.mjs`.
  The three binaries, `manifest.json` and `sources.json` are versioned for hosts without Cargo (ADR 0012).
- `scripts/` — shell tools (tokens, palette, i18n, links, budgets); pure helpers in `scripts/lib/`.
- `tests/unit/**` (Vitest + fast-check), `tests/e2e/**` (Playwright + axe on the built site).
- Folder patterns: parser `unknown → Result`, codec `decode ∘ encode = id`, transform, fold, compiler, formatter.
- Shell code (adapters, islands, views, scripts) may do I/O and fail loudly; the core returns `Result`.
- Reading room (ADR 0014): a decorative three.js scene behind the essay pages, seen where the opaque sheet that
  carries the text is not — the band above it on every screen, the gutters on wide ones. `src/core/chrome/room.ts`
  decides off / still / live before anything is downloaded; `three` is imported only by
  `src/islands/scenes/reading-room.ts` and has its own budget. Its sound (decision 19) is off by default,
  computed in the browser (no audio files) and starts only at a trusted gesture of the reader on the page, never
  at load.
- Navigation between works (ADR 0015): the end of an essay is one next reading on the bridge, up to three related
  works and the reading path (`src/core/reading/continuation.ts`, pure). The cross-document view-transition opt-in
  is an inline `<style>` in every head (BaseLayout, 404) allowed by its CSP hash, never in a stylesheet: Chromium
  reads it when `<body>` is inserted, before the site's sheets arrive. A work's morph name
  (`vt-<form>-<translationKey>`, `src/core/chrome/transition.ts`) goes by role: the heading of its page always
  carries it, a title in a list only under the pointer or the focus (`motion.css`; not scroll-driven, Chromium
  does not capture such names), unique per page. `BaseLayout` declares speculation rules (`moderate` prerendering
  of the site's pages): a JSON `<script type="speculationrules">` allowed by its CSP hash, not executable code;
  islands with side effects wait for `prerenderingchange` while `document.prerendering`.
- Scope (ADR 0013): the `domains` facet is closed and two-tiered — eleven core disciplines and eleven
  foundations (`src/core/domain/facets.ts`, rules in `src/core/domain/scope.ts`). Every essay declares at least
  one core discipline (the content schema rejects it otherwise); both locales of a work declare the same
  domains; the scope pages (`/pt/escopo/`, `/en/scope/`) are computed from the corpus.
- Ontology: `src/content/concepts/*.json` + `src/core/ontology/**`; the guide is [docs/ontologia.md](docs/ontologia.md)
  (categories, relation constraints, what the build rejects, how to add a concept).
- CI: `.github/workflows/ci.yml` (quality, wasm, build, e2e); deploy: `deploy.yml` (configure-pages → Pages);
  release: `release.yml` (a tag `vX.Y.Z` publishes the CHANGELOG section, ADR 0010). `main` is protected: PRs only,
  six required checks, auto-merge waits for them.

## Commands

```sh
pnpm install --frozen-lockfile   # never add, remove or upgrade dependencies without being asked
pnpm check            # types (astro check + tsc), lint, format, tokens, palette, i18n, unit tests
pnpm test             # vitest; replay a property failure with FC_SEED=<seed> pnpm test
pnpm build            # build:wasm → astro build → pagefind (validated prebuilt kernels without Cargo)
node scripts/build-wasm.mjs --rebuild # require Rust; regenerate the versioned kernels and manifests
node scripts/build-wasm.mjs --prebuilt --check # validate integrity and source fingerprint without Rust or writes
pnpm exec astro build # site only, reusing src/wasm/*.wasm
pnpm check:links && pnpm check:budgets && pnpm check:robots   # on dist/, after a build
pnpm test:e2e         # Playwright on dist/ via `astro preview` (build first)
pnpm tokens           # regenerate src/styles/tokens.css (a hook does it when tokens.json is edited)
pnpm check:wasm       # cargo fmt, clippy (host + wasm32), cargo test in wasm/
pnpm format           # prettier --write (never on src/content: it is ignored on purpose)
```

## Non-negotiable rules

1. **Functional core purity.** `src/core/**`: no I/O, `node:*`, DOM, `astro:*`, `import.meta`, `Date.now()`,
   `new Date()`, `Math.random()`, `console`, `throw`; no imports from outside `src/core`. Inject clocks and
   seeds; return `Result` (`src/core/algebra/result.ts`); `readonly` data; exhaustive `switch` with `absurd()`.
   Local mutation is fine; mutating inputs is not. ESLint enforces this — fix the code, never the rule.
2. **Parse, don't validate.** Untyped input (frontmatter, `.bib`, `.tsv`, JSON) is parsed once, at the boundary,
   into branded types (`src/core/domain/identifiers.ts`). Accumulate content errors so authors see them all.
3. **Information preservation.** Every text transform is injective: plain text unchanged (structure only added)
   or the original kept in a `data-*` attribute. Prove it with a fast-check property test.
4. **Content is pure Markdown** with the closed directive language of docs/arquitetura.md §5. No JSX/MDX.
   Unknown block directives fail the build. **Math only with `$$…$$`** (single `$` is currency: "R$ 5,00").
5. **Tokens only.** Use `--paper*`, `--ink*`, `--rule*`, `--link`, `--focus`, `--mark`, `--stratum-*`, `--step-*`,
   `--space-*`, `--duration-*`, `--ease-*`, `--font-*`, `--leading-*`, `--measure`. No hard-coded colours, no
   `linear-gradient()`, durations only from `--duration-*`. Respect `--motion`, reduced motion, forced colors.
   The `--room-*` tokens colour the reading room only (decorative, never behind text); its shaders take every
   colour from tokens too.
6. **Strata are never shown by colour alone**: always simplex glyph + text label (WCAG 1.4.1).
7. **i18n with parity.** UI strings come from `src/core/i18n/catalogs/*.ts` (`defineMessages`, pt-BR + en, same
   keys and `{placeholders}`). Every essay, lab and page exists in both locales with the same `translationKey`.
8. **Citations** go through the citation stage (`[@key]`): ABNT NBR 10520/6023 in pt-BR, APA 7 in en.
9. **Accessibility**: WCAG 2.2 AA (AAA contrast via tokens), semantic HTML, keyboard, visible focus, `lang` on
   foreign words, `aria-live` for dynamic results, a useful no-JS fallback for every `ft-*` island.
10. **Never edit `src/styles/tokens.css`** — edit `src/core/design/tokens.json` and run `pnpm tokens`.
11. **Never disable, skip or weaken a check** (lint rule, threshold, budget, test, CI step) to make CI green.
    Fix the cause; if a rule is genuinely wrong, change it in its own commit with the reason, or write an ADR.
12. **Before committing**: `pnpm check` and `pnpm exec astro build` (or `pnpm build`) must pass with no new
    warnings; for UI changes also `pnpm check:links`, `pnpm check:budgets` and `pnpm test:e2e`.

## Conventions

- TypeScript strictest + `erasableSyntaxOnly`: no enums, namespaces or parameter properties; relative imports
  with the `.ts` extension; `import type` for types. Scripts run with `node file.ts` (type stripping).
- Comments and JSDoc in English, citing the method or reference behind non-obvious code. `docs/*.md` in pt-BR.
- Markdown stages: claim directives via `node.data.hName`; never descend into `code`, `inlineCode`, `math`,
  `inlineMath`, `html` or link URLs; report with `file.message(reason, node, 'stage:rule')`, fatal with
  `file.fail`; export page metadata through `file.data.astro.frontmatter`.
- Interactive behaviour = one custom element `ft-*` per file in `src/islands/elements/`, guarded against double
  definition; non-trivial logic goes to `src/core` with tests. Never add global `<script>`s.
- Internal links use `import.meta.env.BASE_URL` / the route codec; URLs end with `/` (`trailingSlash: 'always'`).
- Conventional Commits; one PR per subject, with the repository template. A change to the platform adds one line
  under "Não lançado" in `CHANGELOG.md` (ADR 0010). Do not commit `dist/` or generated reports. The versioned
  `src/wasm/*.wasm`, `manifest.json` and `sources.json` must be regenerated together after changes to their
  Rust/configuration inputs or `scripts/build-wasm.mjs` (ADR 0012); never edit them by hand.
- Documentation in pt-BR under `docs/`; a dated plan of a review round goes to `docs/planos/`.
