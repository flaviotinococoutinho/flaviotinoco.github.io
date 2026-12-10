# Registro de mudanças

Mudanças notáveis da plataforma do site: código, pipeline de compilação, linguagem de autoria,
verificações e implantação. O formato segue o [Keep a Changelog 1.1.0](https://keepachangelog.com/pt-BR/1.1.0/)
e as versões, o [Versionamento Semântico 2.0.0](https://semver.org/lang/pt-BR/) (regras em
[docs/versionamento.md](docs/versionamento.md) e [ADR 0010](docs/adr/0010-versionamento-semantico.md)).

O conteúdo não é versionado aqui: cada ensaio, laboratório e página declara `published` e `revisions` no
próprio frontmatter.

## [Não lançado]

### Adicionado

- Escopo do site como vocabulário fechado e medido ([ADR 0013](docs/adr/0013-escopo-do-site.md)): a faceta de
  domínio se divide em onze disciplinas do núcleo e onze fundamentos (`src/core/domain/scope.ts`); um ensaio
  sem disciplina do núcleo não compila, e ao menos 75 % das obras devem declarar uma
  (`tests/unit/content/scope.test.ts`). Páginas `/<lang>/escopo/` (`/scope/`) e uma por disciplina, com a
  matriz de cobertura disciplina × estrato calculada do acervo, o que fica de fora e os fundamentos de cada
  disciplina; entradas no cabeçalho, no rodapé e na paleta de comandos.
- Laboratório `flags` ("Flags e estados"): o reprodutor de vídeo do ensaio "A segunda flag" em duas
  representações que recebem os mesmos eventos, com as oito configurações de três flags, os eventos que o
  autômato recusa e a redundância do histórico (`src/core/labs/flags.ts`, `ft-lab-flags`).
- Página inicial: a proposição do site como título, as chamadas, o acervo em números e o laboratório de flags
  em forma compacta na primeira tela; sem JavaScript, a mesma figura desenhada na compilação.
- Sala de leitura ([ADR 0014](docs/adr/0014-sala-de-leitura.md)): nos ensaios, uma cena three.js (mesa,
  estante, janela com chuva, vela) atrás do texto, que continua sobre uma folha opaca com os tokens de papel.
  A decisão de mostrá-la é uma função pura (`src/core/chrome/room.ts`): nada é baixado com economia de dados,
  contraste aumentado ou renderizador por software; com movimento reduzido fica um quadro. A sala é calculada do site: a estante é o acervo (uma lombada por ensaio,
  um caderno por laboratório, cor do estrato), a obra lida fica sobre a mesa sob o simplexo do seu estrato, a
  vela queima com o progresso da leitura e a chuva cede no fim. Preferência `room` (automática por padrão,
  ligada, desligada) no painel; tokens `--room-*`; dependência `three` 0.187.0, isolada num módulo sob demanda.
- Laboratório `pipeline` ("O pipeline"): um pipeline de ETL de até seis etapas sobre uma distribuição exata de
  144 vendas; depois de cada etapa, a informação mútua com a venda inteira e com uma pergunta escolhida pelo
  leitor, calculada por `information.wasm`, e a etapa em que a pergunta deixa de ser respondida
  (`src/core/labs/pipeline.ts`, `ft-lab-pipeline`); embutido no ensaio de ETL.
- Cartões de compartilhamento: um PNG de 1200 × 630 por ensaio e laboratório e um do site por língua
  (`/<lang>/card/<tipo>/<slug>.png`), gerados na compilação por satori e resvg a partir de um modelo puro
  (`src/core/chrome/card.ts`): estrato com glifo e nome, título, descrição, disciplinas e, nos laboratórios, a
  miniatura. Toda página declara `og:image` (com dimensões e texto alternativo) e `twitter:card`. As fontes dos
  cartões são instâncias TTF estáticas (`scripts/fonts/build_card_fonts.py`), porque o satori não lê WOFF2.
- Memória de leitura (`ft-reading-memory`, `src/core/reading/memory.ts`): ao voltar a um ensaio, o leitor vê
  onde parou (seção e porcentagem) e pode continuar dali, com o foco levado à seção, ou esquecer. O registro
  fica só no `localStorage`, limitado a 40 ensaios; uma visita que só espia o topo não apaga o lugar. A vela da
  sala de leitura começa tão gasta quanto o leitor a deixou.
- Orçamentos: todo módulo do pacote do site passa a ter teto de 16 KiB em gzip, e a cena da sala de leitura,
  de 140 KiB (`pnpm check:budgets`).

- Frentes temáticas e orientação de lugar digital na página inicial (`Frentes de investigação` com marcas
  vetoriais estruturais para engenharia de software, otimização, sistemas de informação e filosofia aplicada;
  destaque triplo para Laboratório, Ontologia e Fórmulas em palavras), marcação facetada de domínios nos cartões
  e cabeçalhos de ensaio, linha de suspensão (`hangline`) nos ensaios e distinção geométrica por traço tracejado
  para objeções dialéticas no mapa do argumento.
- Três novos ensaios bilíngues (`O registro não é a coisa`, `O ótimo é inimigo do prazo` e `Mudar sem quebrar`),
  onze conceitos SKOS (sistemas de informação, registro, transação, idempotência, lei de Amdahl, algoritmo de
  aproximação, complexidade essencial e acidental, camadas de ritmo, gramática visual, registro de decisão
  arquitetural e lei de Conway), cinco fichas de fórmula com versão em palavras e 23 referências primárias
  verificadas em `bibliography/main.bib`, além do ensaio `A segunda flag`.
- Sala de leitura interativa ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisões 15 e 16): para quando o
  leitor para (todos os quadros enquanto ele se mexe, 15 por segundo até 20 s, depois um quadro parado, `pace`
  em `src/core/chrome/room.ts`) e responde à mão nas calhas: o olho acompanha o ponteiro (paralaxe), a chama se
  inclina com o ar da mão, o vidro embaçado se limpa por onde ela passa, e o livro sob o ponteiro sai da
  estante com o título ao lado; um clique abre a obra. Títulos e endereços em `/<lang>/shelf.json`, da mesma
  lista que o atributo `shelf` (`src/adapters/astro/shelf.ts`), baixados só depois que a sala acende.
- Som da sala ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisão 19;
  [plano de 22/11/2026](docs/planos/2026-11-22-som-da-sala.md)): nos ensaios, um som de ambiente calculado no
  navegador, sem arquivo de áudio (chuva no vidro, fogo, vento, páginas e pena), com o gerador "Medieval Library"
  do myNoise como modelo: predefinições, um controle por camada no painel e a mistura que oscila devagar. A sala
  comanda o som: a chuva cede no fim do ensaio, o vento cresce com a rolagem e uma página vira a cada seção.
  Preferência `sound`, desligada por padrão; começa no primeiro gesto do leitor na página, nunca ao carregar, e
  pausa com a aba oculta. Modelo e síntese puros (`src/core/chrome/sound.ts`, `sound-synth.ts`), motor Web Audio
  sob demanda (`src/islands/scenes/room-sound.ts`), ilha `ft-room-sound`.
- Navegação entre obras ([ADR 0015](docs/adr/0015-navegacao-entre-obras.md);
  [plano de 10/12/2026](docs/planos/2026-12-10-navegacao-entre-obras.md)):
  - o fim do ensaio indica **uma** próxima leitura no estrato seguinte da ponte: a obra mais próxima pelo
    conceito (similaridade de Lin, média do melhor par), com o motivo da proximidade. Seguem até três obras
    próximas de qualquer estrato (`src/core/reading/continuation.ts`, `Continuation.astro`);
  - o ensaio diz a sua posição no caminho de leitura ("Ensaio 3 de 8 na ponte"), com o anterior e o seguinte
    (`ReadingPath.astro`, `rel="prev"` e `rel="next"`);
  - o título que o leitor segue, com o ponteiro ou com o teclado, passa da lista ao cabeçalho da página
    (transições de vista entre documentos, nomes por papel em `motion.css`). Trocar de idioma transforma o
    cabeçalho na sua tradução;
  - as páginas do site são pré-renderizadas com avidez `moderate`, por regras de especulação permitidas por
    hash na política de segurança. A sala de leitura espera a ativação da página para começar.

### Alterado

- Dependências: Astro 7.5 (Vite 8.4, Rolldown 1.4), KaTeX 0.19.1 (a versão fixada em `pnpm-workspace.yaml`
  estava em 0.19.0, abaixo do `package.json`), satori 0.64, `@retorquere/bibtex-parser` 14, Vitest 5.1,
  fast-check 4.11, ESLint 10.16, typescript-eslint 8.75, Prettier 3.10, Playwright 1.66 e `codeql-action`
  4.39.4, no lugar dos PRs do Dependabot #66, #67 e #68. O TypeScript fica em 6.0.3, o maior que o
  typescript-eslint 8.75 aceita (`< 6.1`). No site publicado: as faces de fallback das fontes passam a ser só a
  regular, até o peso 500, e o navegador sintetiza negrito e itálico enquanto a fonte não chega, mais perto da
  forma final do que o regular de antes; nos cartões de compartilhamento o texto se move até 2 px; o HTML é o
  mesmo.
- Laboratórios, o que cada página baixa: o kit sai de `src/islands/elements/` para `src/islands/lab-kit.ts`, ao
  lado dos outros módulos de apoio (em `elements/`, o glob do registro lhe dava um carregador que nenhuma tag
  chama, e o Rolldown 1.4 monta o objeto de namespace do módulo para esse `import()`; toda tag `ft-*` volta a
  ser um arquivo de `elements/`, e todo arquivo de lá uma tag). A alternativa em texto de cada laboratório ganha
  módulo próprio (`src/core/labs/summary/`), e o que a tabela de parâmetros lê dos laboratórios de flags e do
  pipeline sai dos modelos (`src/core/labs/vocabulary/`): o pedaço que todo laboratório baixa deixa de levar as
  frases dos outros sete e os dois modelos, e fica em 15,1 KiB em gzip (teto de 16). Cada página de laboratório
  baixa de 2,6 a 3,8 KiB a menos em gzip.
- Sala de leitura, objetos modelados sobre objetos reais ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisão
  20; [plano de 10/12/2026](docs/planos/2026-12-10-vela-e-objetos.md)):
  - a vela fica num castiçal de latão torneado, com copo e escorridos que se formam e são consumidos com a
    leitura, normal da cera por pixel e chama nas zonas descritas por Faraday;
  - os livros são de capa dura, em couro ou tecido, com nervos, filetes e douração, e a cor do estrato é
    tomada em OKLCH (`clothOf`);
  - a madeira é maciça, com anéis; a janela de guilhotina é recuada, com a rua atrás da chuva; a luz é GGX;
  - o GLSL da cena é minificado na compilação (`src/adapters/astro/glsl.ts`), e a cena segue abaixo do teto
    de 140 KiB.
- Direção de arte ([plano de 30/11/2026](docs/planos/2026-11-30-direcao-de-arte.md)): as imagens do site passam a
  ser vistas de um só objeto, a construção do tetraedro dos estratos, um vértice por passo, em que cada aresta e face
  guarda a cor do estrato em que nasceu (`src/core/chrome/plate.ts`, prancha axonométrica com teste de face de
  costas e sombreamento de Lambert). A ponte da página inicial mostra quatro quadros dessa construção, um sobre cada
  passo, e gira com a rolagem (`<ft-bridge-plate>`, efeito cinético de profundidade; parado com movimento reduzido)
  no lugar da paralaxe (`ft-depth-scene` e `[data-depth]` saíram). Cada página de estrato tem o seu quadro como
  emblema. Os cartões de compartilhamento desenham a prancha até o estrato da obra, numa vista própria da obra e
  igual nas duas línguas. O cartão de laboratório desenha a miniatura com o traço na escala certa. Saiu a
  "passagem". O título se ajusta ao comprimento e a descrição é cortada no fim de uma oração. As miniaturas mantêm o
  traço em qualquer largura, e a do mapa logístico foi redesenhada. Na sala de leitura, a luz ganha direção e lugar
  (a janela cai pela sala, a vela tem poça própria) e um ombro nos realces que preserva as sombras da noite.
- Arte das páginas fora dos ensaios ([plano de 28/11/2026](docs/planos/2026-11-28-arte-e-experiencia.md)): o mapa
  da ontologia e o reticulado entram no grid (`.wide`: começam na borda do título, não na da janela); na página de
  conceito, o glifo da forma de uma obra (¶ Ensaio) fica no tamanho do rótulo e as subseções ganham espaço antes
  do título; os conceitos de um estrato vêm em colunas (a página "Formal" encurtou 13 %); na página inicial e nas
  dos estratos, os laboratórios aparecem como ladrilhos com a miniatura da compilação (`LabTile.astro`; no início,
  com o glifo e o rótulo do estrato), sem JavaScript novo. Guardado por `tests/e2e/composition.spec.ts`.
- Leitura dos ensaios ([plano de 26/11/2026](docs/planos/2026-11-26-experiencia-de-leitura.md)): o texto
  primeiro. O cabeçalho cabe em uma linha de contexto, título e subtítulo, uma de fatos e uma do estado epistêmico;
  o resumo fica recolhido sob "▸ Resumo e palavras-chave"; o sumário vem depois da introdução, antes da primeira
  seção (contrato editorial nos 16 ensaios). Nos oito ensaios, o primeiro parágrafo passou de 2,03 a 0,96 tela no
  desktop e de 2,81 a 1,21 no celular. O fim leva adiante: próximo na ponte, conceitos, revisões. Saíram do
  cabeçalho a "passagem" entre estratos e o número de palavras.
- Hierarquia de leitura dos ensaios ([plano de 22/11/2026](docs/planos/2026-11-22-hierarquia-de-leitura.md)): o
  sumário é o roteiro do argumento (tipo de cada seção em símbolo e rótulo, tese e conclusão em peso maior, minutos
  por seção com pontilhado guia; `sectionWords` e `sectionMinutes`) e abre o corpo de todo ensaio, antes da
  epígrafe e do parágrafo de abertura (contrato editorial); o resumo segue a medida do texto; "Revisado em" leva ao
  histórico; no índice de ensaios, cada estrato mostra a pergunta-guia e o método, na margem nas telas largas.

- Ambiente rústico em todo ensaio ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisão 17): o artigo é uma
  folha de papel no seu suporte de madeira, sobre uma mesa velha, só com CSS (`room.css`, `--wood-image` em
  `texture.css`): sem script, sem download, sem movimento. A sala em 3D é a versão acesa. A mesa dá lugar à cena
  acesa e some no modo de foco, com contraste aumentado, com cores forçadas e na impressão.
- Proveniência das obras: por decisão do autor, os ensaios e laboratórios publicados até 16/11/2026 deixam de
  declarar o uso de IA. O campo `provenance` passa a opcional (`src/content.config.ts`); o contrato editorial
  (`tests/unit/content/syntax.test.ts`) exige a nota só de quem declarar; guia e programa editoriais, "Sobre" e
  "Colofão" acompanham.
- Sala de leitura em todas as telas ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisão 18): todo ensaio
  reserva uma faixa entre o cabeçalho e a folha (`--room-headroom`, de 110 a 152 px), que é mesa sem a cena e
  sala com ela; a folha passa a ser a da página, em fluxo, e acender a sala não move nada. Abaixo de 96 px de
  calha a sala é composta na faixa (`roomStage`: estante com o acervo, janela, vela e simplexo no peitoril);
  nas telas largas continua nas calhas. Só as partes da janela que a página deixa à vista são desenhadas
  (`roomRegions`, uma tesoura por parte), e nenhum quadro quando nenhuma está na tela. Paralaxe de rolagem
  (`scrollDrift`), sombra da folha também na borda de cima e vinheta. A preferência `room` (`auto` | `on` |
  `off`) é automática por padrão e fica só no painel; no toque, o primeiro toque num livro o nomeia e o
  segundo abre a obra.
- Preferências: ler, gravar e aplicar ficam num armazenamento compartilhado (`src/islands/preferences-store.ts`)
  que relê o que está guardado antes de mudar uma chave, para que dois controles não se sobrescrevam; o painel
  espelha mudanças feitas por outro controle da página.
- Faceta de domínio: `technology` passa a `information-technology`; entram `software-architecture`,
  `systems-design`, `systems-optimization` e `data-engineering`; quatro ensaios e treze conceitos foram
  reclassificados (sem mudança de prosa; a revisão está registrada em cada ensaio).
- Página inicial: as "frentes de investigação" passam a ser geradas do modelo de escopo (cinco frentes, com
  suas disciplinas e a obra mais recente de cada uma); os simplexos acompanham a seção da ponte.
- Esquema de conteúdo: o `widget` de um laboratório deriva de `WIDGETS` (uma lista só).
- Contrato editorial do corpus (`tests/unit/content/syntax.test.ts`): a data de publicação e a nota de
  proveniência combinadas valem só para os nove textos-semente (lista fechada, conferida nas duas línguas);
  toda obra segue o contrato geral, que passa a exigir a primeira revisão no dia da própria publicação,
  revisões em ordem de data e nota de proveniência sempre que houver assistência ou faltar revisão.
- Identidade do site nos catálogos (`site.tagline`, `site.description`): foco declarado em engenharia de
  software e computação ([plano de 10/11/2026](docs/planos/2026-11-10-foco-em-engenharia-de-software.md)).
- Léxico: `flag` e `statechart` em `lexicon/estrangeirismos.tsv`; vocabulários fechados dos testes de
  conteúdo com os conceitos e as chaves bibliográficas de estado e autômatos.
- Signos do papel argumentativo (`src/core/reading/argument.ts`): círculos, quadrados e losangos davam lugar a
  confusão com os simplexos dos estratos (o ponto da Filosofia lia-se como "pergunta"); passam à notação
  lógica, em pares: premissa ∵ e conclusão ∴, tese ⊢ e aplicação ⊨, objeção ¬ e resposta ¬¬, pergunta ? e
  prova ∎, definição ≔ e exemplo ∈. A gramática dos signos do site fica escrita em
  [docs/arquitetura.md](docs/arquitetura.md) §6.
- Blocos de código: um tema do próprio site no lugar dos temas do GitHub, cujos azuis, roxos, laranjas e
  verdes competiam com as cores reservadas (um azul lia-se como link, um laranja como o estrato de valor) e cujo
  fundo branco ou quase preto abria um buraco no papel. O realce passa a ser tipográfico, como nas linguagens de
  publicação (ALGOL 60, WEB): palavras reservadas em negrito (só palavras, nunca `=` ou `=>`), comentários na
  tinta secundária, o resto na tinta do texto, sobre o papel rebaixado (`src/adapters/astro/code.ts`). Um tema
  só serve aos quatro esquemas de cor; as cores forçadas mantêm o negrito.
- Laboratório "O pipeline": as duas barras de cada etapa (uma delas na cor dos links) passam a um indicador só,
  contorno e preenchimento; o preenchimento, a pergunta, nunca passa do contorno, a venda inteira, o que é a
  própria desigualdade do processamento de dados.
- Página inicial: a obra "mais recente" de cada frente passa a vir de um emparelhamento máximo entre frentes e
  obras (algoritmo de caminhos aumentantes de Kuhn, `latestByAxis` em `src/core/domain/scope.ts`): uma obra com
  disciplinas de duas frentes aparece numa só ("Flags e estados" e "O pipeline" apareciam duas vezes cada), e
  nenhuma frente que tem obras fica vazia. Obras do mesmo dia se ordenam pela chave de tradução, e não pelo
  título traduzido, para que as duas línguas mostrem as mesmas obras.
- Índice dos laboratórios: a abertura não diz mais quantos são nem de que áreas ("Seis laboratórios… de sinais,
  informação, dinâmica e probabilidade" já eram oito, de mais áreas); cada cartão nomeia o seu resultado. A
  abertura das frentes ("Onze disciplinas em cinco frentes") ganhou teste contra o modelo de escopo.

### Removido

- `Backlinks`, o que nenhuma página chamou desde que o componente entrou (19/10/2026): a variante por obra
  ("Obras com conceitos em comum", com `sharedConcepts` e `SharedWork` no núcleo) e a seção com título própria,
  com as três chaves de mensagens e os dois seletores CSS que só elas usavam. A página do conceito, a única que o
  chama, continua com a mesma lista.

- Sobras do que já tinha saído do site ([plano de 30/11/2026](docs/planos/2026-11-30-coerencia.md)):
  - as funções do campo de partículas no núcleo `dynamics` (`flow_*`; recompilado: 10 435 → 7 701 bytes, os
    outros dois núcleos idênticos byte a byte);
  - a matriz SVG da simulação de discromatopsia;
  - o papel de Toulmin do mapa do argumento;
  - oito exportações, quatro seletores CSS e dezesseis chaves de mensagens sem uso.

  A documentação passa a descrever o estado atual:
  - o colofão sem o mapa do argumento;
  - os ADRs 0003, 0004, 0006 e 0007 com o estado real;
  - a árvore da arquitetura e as medições dos requisitos refeitas;
  - os planos datados com o PR que os mesclou.

- Recursos que não agregavam à leitura ([plano de 26/11/2026](docs/planos/2026-11-26-experiencia-de-leitura.md)):
  o mapa do argumento na margem (repetia o sumário e as linhas "Apoia-se em"; `ft-argument-map`,
  `src/core/reading/argument-map.ts` e `layout.ts`); o modo "fixado" das passagens horizontais, que tomava a
  rolagem do leitor (`ft-horizontal`: fica a região rolável nativa); a revelação na rolagem e o campo de partículas
  da página inicial (`ft-ambient-field`); a simulação de visão de cores do painel (`cvd`; a verificação continua em
  `pnpm verify:palette`).

### Corrigido

- Régua de leitura: a faixa termina dentro da janela exatamente, e não só até o arredondamento. Em ponto
  flutuante, (altura da janela − altura da faixa) + altura da faixa passa da janela por uma unidade na última
  casa quando a faixa tem menos da metade da janela (lema de Sterbenz); `clampBand` sobe a faixa pela sobra
  medida. O contraexemplo que o fast-check 4.11 achou virou teste.
- Transição entre páginas: o Chromium a descartava em parte das navegações ("ViewTransition opt-in disabled";
  16 de 74 do índice a um ensaio, depois de uma pausa do ponteiro sobre o link). Ele lia a adesão
  `@view-transition` quando o `<body>` era inserido, antes de a folha de estilos chegar. A adesão passa a um
  `<style>` em linha no `<head>` de toda página, permitido por hash: 0 de 24 nas mesmas condições. O e2e da
  sala de leitura deixou de tolerar o erro ([ADR 0015](docs/adr/0015-navegacao-entre-obras.md), decisão 3).
- Sala de leitura, o clique no livro ([ADR 0014](docs/adr/0014-sala-de-leitura.md), decisão 16): abre o livro
  que o rótulo nomeia. Antes o clique testava o acerto de novo, e a sala se move sob a mão parada (o olho que a
  acompanha, a sala que um governador esgotado aquieta). Um livro escolhido na borda escorregava de sob o
  ponteiro, o rótulo sumia e o clique não abria nada. Um teste e2e reproduz o caso.
- Conversão OKLCH → sRGB: as matrizes inversas são calculadas das diretas, e não copiadas com dez dígitos. A
  ida e volta errava até 10⁻⁶ por componente; agora erra até 3 × 10⁻⁸, a emenda da própria função de
  transferência sRGB. O mapeamento para o gamute devolve uma cor dentro dele sem tolerância: perto do preto a
  raiz cúbica da luminosidade ampliava a sobra de 10⁻⁶ que a conversão cortava para 10⁻⁴ de luminosidade.
- Ritmo das páginas: toda página começa à mesma distância do cabeçalho (`--space-3`) e termina à mesma
  distância do rodapé (`--space-4`), numa regra só de `layout.css`; antes o laboratório, a ontologia, as
  fórmulas e o glossário começavam colados ao cabeçalho e o escopo a 42 px.
- Transição entre páginas: respeita também a escolha de movimento reduzido do painel (a duração é escalada por
  `--motion`), e não só a do sistema.
- Sala de leitura: com a sala desligada no painel, ou com economia de dados sem pedido, o ensaio não reserva a
  faixa acima da folha (só empurraria o texto); a mesa continua.

- Separadores "·" nas linhas de metadados (ensaio, cartões, listas de disciplinas, laboratório do pipeline): o
  ponto ficava antes do item seguinte e abria a linha quando ela quebrava, lido como marcador de lista; agora
  fica preso ao item anterior por um espaço não separável, e a quebra vem depois dele
  (`src/core/chrome/runin.ts`, `::after` no CSS). A seta da dica das passagens horizontais não fica mais sozinha
  numa linha.
- Laboratórios: o campo de texto pede o teclado numérico só quando o alfabeto é de dígitos; o histórico de eventos
  de "Flags e estados" e as etapas de "O pipeline" são letras, que o teclado numérico do celular não digita.
- Mapa do argumento aberto (`ArgumentMap.astro`, `ft-argument-map.ts`): removido o elemento `<title>` redundante
  dentro dos nós SVG cujo `aria-label` já nomeia o tipo e a seção, evitando concatenação duplicada do texto
  visível na auditoria do critério 2.5.3 da WCAG 2.2 (`label-content-name-mismatch`).
- Contraste dos blocos de código (WCAG 2.2, critério 1.4.3): os temas `github-light` e `github-dark` do Shiki
  desenhavam variáveis a 3,49:1 e comentários a 3,05:1. Os blocos passam ao tema tipográfico do site (em
  "Alterado"), com as duas tintas a 7:1 ou mais nos quatro esquemas; o teste de guarda
  `tests/unit/guardrails/code-contrast.test.ts` verifica dez linguagens.
- Build na Hostinger sem `cargo`: módulos WebAssembly versionados, com validação de integridade e das fontes
  antes de compilar o site e o índice de busca ([ADR 0012](docs/adr/0012-hostinger-build.md)).
- Validação portátil dos artefatos WASM: tamanho original e SHA-256 atestam integridade; o tamanho gzip é
  recalculado por ambiente, pois depende da implementação de zlib.

## [0.3.0] - 2026-10-21

### Adicionado

- Acervo de fórmulas ([ADR 0011](docs/adr/0011-acervo-de-formulas.md)): registro em `src/content/formulas/*.json`
  (36 fórmulas, nome, TeX canônico, significado, leitura em voz alta, símbolos, conceitos e fontes nas duas
  línguas), núcleo `src/core/formulas/`, páginas `/<lang>/formulas/` e `/<lang>/formulas/<slug>/`, exportação
  `/formulas.json`, entrada na navegação, na paleta, no rodapé e na página 404.
- Versão em palavras sob toda equação numerada (estágio `latex`: `details.formula__words`, `aria-describedby`)
  e sob a notação de cada conceito; teste de guarda `tests/unit/guardrails/formulas.test.ts` (todo bloco `$$`
  rotulado, todo rótulo com fórmula, toda notação com ficha).
- Leitura assistida: preferências `spacing` (espaçamento amplo, valores do critério 1.4.12 da WCAG 2.2),
  `ruler` (régua de leitura, `ft-reading-ruler`, geometria pura em `src/core/chrome/ruler.ts`) e `focus` (modo
  de foco: sem textura nem campo ambiente, marginália discreta); teste e2e `spacing.spec.ts` aplica o critério
  1.4.12 a todas as páginas de duas formas.

### Alterado

- Orçamento de HTML por página: 150 → 160 KiB (ADR 0011 altera a decisão 3 do ADR 0009; medição no ADR).
- Impressão: `[data-reveal]` sem animação e conteúdo de `details` exposto via `::details-content`.
- Diagnóstico novo do estágio `latex`: `missing-formula` (equação numerada sem fórmula no acervo).

### Corrigido

- Controles de formulário nunca alargam o contêiner: o seletor de conceitos da página de comparação (opção
  mais longa com espaçamento amplo) transbordava a janela a 390 px.
- Exportação LaTeX: um `[` literal logo depois de uma citação (`@k[` seguido de quebra de parágrafo) era lido
  como argumento opcional e podia engolir o bloco seguinte; o exportador termina a citação com `\relax`.

## [0.2.0] - 2026-10-21

### Adicionado

- Bibliografia: analisador BibTeX, estilos ABNT NBR 6023/10520 e APA 7, estágio de citações, "como citar",
  citações schema.org e exportação `.bib` ([#3](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/3)).
- Facetas de domínio novas (filosofia aplicada, comportamento, ciência da computação, sistemas de informação,
  engenharia de software, tecnologia e metodologia), vocabulário de qualidades e taxonomia de termos de ligação
  (ADR 0006); modelo das resenhas (ADR 0007) (#3).
- Ontologia de conceitos: grafo tipado em três níveis, garantias topológicas na compilação, medidas de
  informação, páginas de conceito, ontologia e glossário, exportações JSON-LD e JSON
  ([#24](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/24)).
- Laboratórios interativos sobre os núcleos WebAssembly: Fourier e Gibbs, amostragem, entropia e Huffman, canal
  ruidoso, mapa logístico, teorema central do limite; campo ambiente na página inicial
  ([#25](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/25)).
- Páginas fora dos índices de busca até o lançamento: opção de compilação `SITE_INDEXING` e
  `pnpm check:robots` (ADR 0008) ([#27](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/27)).
- Registro de mudanças, regras de versionamento (ADR 0010) e workflow de _release_ a partir de _tags_ `vX.Y.Z`.
- Páginas da ontologia: estrutura (nível superior e vocabulário), comparação (comparar, conceitos-ponte, comunidades) e reticulado das obras, com navegação local (ADR 0009) (#30).
- Testes unitários e de propriedade do núcleo dos laboratórios (`tests/unit/labs/`) (#30).
- Sete conceitos-ponte: abstração, heurística, otimização, otimização combinatória, complexidade computacional, ocultação de informação e satisficing, com oito fontes novas na bibliografia (#31).
- Guias `docs/ontologia.md`, `docs/requisitos-nao-funcionais.md` e `docs/programa-editorial.md`; tabela de estado da implementação datada em `docs/arquitetura.md`; plano da rodada em `docs/planos/` (#32).
- Ícone de toque `public/apple-touch-icon.png`, gerado do favicon por `scripts/icons.ts` (#32).
- Teste e2e de reflow a 320 px em toda página (WCAG 1.4.10) (#33).
- Conjunto de regras da `main`: merge só por pull request, seis verificações obrigatórias, sem exclusão nem _force-push_ (emenda ao ADR 0005) (#32).

### Alterado

- Configurações do pnpm em `pnpm-workspace.yaml`; o campo `pnpm` do `package.json`, que o pnpm já não lia,
  foi removido.
- A paleta de comandos e o painel de preferências carregam seu conteúdo sob demanda, de `/<lang>/palette.json` e `/<lang>/preferences.json`; 14,4 KiB a menos de HTML em cada página (ADR 0009) (#30).
- O breadcrumb de categoria de um conceito aponta para a página de estrutura da ontologia (#30).

### Corrigido

- Grafia do nome do autor na bibliografia (Flávio) (#3).
- Seis páginas acima do orçamento de 150 KiB de HTML (#26, #30).
- O cálculo de marcas de eixo não termina para intervalos abaixo da resolução imprimível (#30).
- O gerador do teste de nomes BibTeX produzia o separador `and`; a propriedade falhava por sorteio (#30).
- Títulos de uma palavra mais larga que a coluna alargavam a página a 320 px (#33).

## [0.1.0] - 2026-10-11

### Adicionado

- Site em Astro 7 com conteúdo em Markdown puro e linguagem fechada de diretivas; núcleo funcional e casca
  imperativa (ADR 0001, ADR 0002).
- Núcleos WebAssembly em Rust, sem `wasm-bindgen` e sem importações (ADR 0003).
- Sistema de cor verificado: tokens W3C DTCG, contraste WCAG AAA e APCA, discromatopsia simulada (ADR 0004).
- Internacionalização pt-BR/en com codec de rotas bijetivo e paridade verificada.
- Camada LaTeX: ambientes `amsthm`, equações rotuladas, ilustrações ABNT e exportação `.tex`.
- Leitura não linear: _stretchtext_, notas laterais, _scrollytelling_, passagem horizontal, mapa do argumento.
- Léxico: estrangeirismos, latinismos, nomes próprios, siglas e homógrafos.
- Integração contínua e implantação no GitHub Pages com ações fixadas por SHA (ADR 0005)
  ([#1](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/1)).

[Não lançado]: https://github.com/flaviotinococoutinho/flaviotinoco.github.io/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/flaviotinococoutinho/flaviotinoco.github.io/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/flaviotinococoutinho/flaviotinoco.github.io/compare/d09aeabb1e32a34a686e7f2be9303c3323136bf9...v0.2.0
[0.1.0]: https://github.com/flaviotinococoutinho/flaviotinoco.github.io/tree/d09aeabb1e32a34a686e7f2be9303c3323136bf9
