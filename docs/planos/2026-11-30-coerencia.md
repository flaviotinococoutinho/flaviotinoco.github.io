# Coerência: o que sobrou do que já saiu, e a documentação do estado atual — 30/11/2026

- Status: executado na branch `flavio/vibrant-hamilton-wowk2z`; aguarda revisão do autor
- Autor: Flávio Tinoco (execução assistida por IA, Claude)
- Relacionados: [plano de 26/11/2026 (experiência de leitura)](2026-11-26-experiencia-de-leitura.md);
  [plano de 30/11/2026 (direção de arte)](2026-11-30-direcao-de-arte.md); [ADR 0003](../adr/0003-wasm-kernels.md);
  [ADR 0006](../adr/0006-niveis-ontologicos-e-taxonomia-de-ligacoes.md);
  [ADR 0007](../adr/0007-resenhas-registro-imparcial-e-leitura.md)

## 1. Pedido

"Remova partes incoerentes com a versão atual do projeto nas documentações, sobra de códigos e artefatos no projeto e
qualquer vieses irrelevante para o estado do projeto atual. Mantenha a coerência do projeto em suas especificações e
testes coerentes com os cenários atuais."

## 2. Método

Quatro varreduras, todas por script, e cada candidato conferido à mão antes de sair:

1. **Exportações de valores** (funções, constantes) de `src/`. Procurei as que nada usa e as que só os testes usam,
   contando também os arquivos de configuração da raiz e os scripts.
2. **Classes CSS** que nenhuma fonte emite, descontando as geradas (KaTeX, rodapés do GFM, `` `${block}__item` ``).
3. **Chaves dos catálogos de mensagens** sem uso, descontando as montadas em tempo de execução
   (`` `${widget}.${key}` `` dos laboratórios).
4. **Documentação:**
   - cada elemento `ft-*` e cada caminho citado em `docs/`, `README.md` e `CLAUDE.md` precisa existir;
   - cada recurso removido nas rodadas anteriores não pode aparecer como presente: mapa do argumento, passagem
     fixada, campo de partículas, simulação de discromatopsia, paralaxe da ponte, "passagem" no cartão.

Também conferi os artefatos versionados. Só `src/wasm/` é gerado e versionado, por decisão (ADR 0012).

## 3. Critério

- **Sai:** a sobra de um recurso que já saiu do site e o código que nada referencia e não pertence a uma capacidade
  documentada.
- **Fica:** a base de uma capacidade documentada como prevista, mesmo sem uso em página. A documentação passa a dizer
  o estado real dela.

| Fica                                                             | Por quê                                                                                                            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Vocabulário de ligações e qualidades (`link-terms`, `qualities`) | Base das resenhas (ADR 0006 e 0007). A integração parou em 19/10 na branch `ws/reviews`; os ADRs agora dizem isso. |
| Filtro de Bloom (`src/core/lexicon/bloom.ts`)                    | O colofão o anuncia como previsto para as ferramentas de terminal; a arquitetura agora diz "ainda sem uso".        |
| Exportação LaTeX (`src/core/latex/export.ts`)                    | Capacidade documentada (guia de LaTeX §7, princípio 5 da arquitetura) e testada contra instantâneos.               |
| "Como citar" (`citeSelf`, chaves `howToCite.*`)                  | Capacidade do núcleo documentada no guia de citações §6; o bloco de interface ainda não existe.                    |
| `noise3`, `lorenz` e as demais funções dos núcleos               | A biblioteca do ADR 0003. Não são sobra de recurso removido.                                                       |
| Testes que garantem que uma preferência antiga é ignorada        | Cenário atual: o navegador de um leitor ainda pode guardar `cvd`.                                                  |

## 4. O que saiu ou mudou

| O quê                                                                                                                                                               | Onde                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O campo de partículas no núcleo `dynamics` (`flow_init`, `flow_step`, `flow_segments_ptr`, `flow_count`), prometido em 26/11 para "a próxima recompilação com Rust" | `wasm/crates/dynamics` (`flow.rs`, o estado fixado, o fluxo do PCG), o invólucro TypeScript, `inArenaScope`, a lista de exportações do build, os testes, o ADR 0003. Recompilado com o Rust 1.97.0 fixado: `signal.wasm` e `information.wasm` saíram idênticos byte a byte; `dynamics.wasm` caiu de 10 435 para 7 701 bytes (−26 %). |
| A matriz SVG da simulação de discromatopsia (`feColorMatrixValues`)                                                                                                 | `src/core/design/cvd.ts` e o teste; o modelo de Machado et al. continua, usado por `pnpm verify:palette`.                                                                                                                                                                                                                            |
| O papel de Toulmin por tipo (`TOULMIN`) e `parseArgumentKind`, do mapa do argumento                                                                                 | `src/core/reading/argument.ts`; a correspondência continua documentada em `docs/leitura-nao-linear.md` §1.5.                                                                                                                                                                                                                         |
| Oito exportações que nada usava                                                                                                                                     | `localeFromParam`, `formulaOfConcept`, `START`, `indexReferences`, `isPerson`, `labelCodec`, `sameLanguage`, `DIRECTED_TYPES`.                                                                                                                                                                                                       |
| Seletores CSS sem elemento                                                                                                                                          | `.chrome-frame`, `.source-keys`, `.no-print` e `[data-island]` (impressão).                                                                                                                                                                                                                                                          |
| Dezesseis chaves de mensagens sem uso, nas duas línguas                                                                                                             | `concept.*` (7), `ontology.measuresHeading`, `ontology.treeNote`, `works.score`, `works.shared`, `lang.current`, `site.tagline`, `formula.facets`, `lab.summary`, `scope.nav`.                                                                                                                                                       |
| O mapa do argumento descrito como presente                                                                                                                          | O colofão, nas duas línguas (com uma entrada no histórico de revisões), `docs/leitura-nao-linear.md`, `ArgumentGlyphs.astro`, `layout.css`.                                                                                                                                                                                          |
| Comentários sobre o que saiu                                                                                                                                        | `ft-preferences.ts` (`ft-depth-scene`), a página inicial (o campo de partículas e a revelação), a arena do Rust.                                                                                                                                                                                                                     |
| O estado real dos ADRs 0006 e 0007, que diziam "implementação em andamento" desde 19/10                                                                             | Agora: vocabulário no núcleo, sem uso em página; motor das resenhas parado na branch `ws/reviews`. Saiu a referência a um `docs/resenhas.md` que não existe.                                                                                                                                                                         |
| A árvore de `src/` da arquitetura                                                                                                                                   | Sem "layout do argumento"; com a sala, o som, os cartões, a prancha, `islands/scenes/` e o estado do filtro de Bloom.                                                                                                                                                                                                                |
| As medições dos requisitos não funcionais, de 21/10 e 16/11                                                                                                         | Uma tabela única, medida hoje, com o teto de cada item.                                                                                                                                                                                                                                                                              |
| O status dos doze planos datados que diziam "aguarda revisão do autor"                                                                                              | Cada um com o PR que o mesclou e a data.                                                                                                                                                                                                                                                                                             |

## 5. O que fica para o autor

1. **As seis branches `ws/*` do remoto** (`addons`, `bib-accidents`, `cli`, `labs`, `ontology`, `reviews`), todas de
   19/10/2026, "interrompidas para a passagem de bastão" e nunca mescladas. São cópias antigas de todo o `src/` (a de
   `labs` ainda tem o campo de partículas). Apagá-las, ou retomar alguma, é decisão sua.
2. **As resenhas** (ADR 0007). Retomá-las ou retirar o vocabulário que as prepara.
3. **Os tetos quase cheios.** A cena da sala está a 2 % do teto e `ft-lab-kit` a 4 % (requisitos, §1).

## 6. Como fica guardado

- `pnpm check`: tipos, lint, formatação, paridade de chaves e testes.
- `pnpm check:wasm` e `node scripts/build-wasm.mjs --prebuilt --check`: os núcleos sem as funções do campo, com a lista
  exata de exportações.
- `pnpm test:wasm`: os testes dos núcleos.
