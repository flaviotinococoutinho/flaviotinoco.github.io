# Navegação entre obras — 10/12/2026

- Status: executado (no [PR #65](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/65))
- Autor: Flávio Tinoco (execução assistida por IA, Claude)
- Relacionados: [ADR 0015](../adr/0015-navegacao-entre-obras.md); [ADR 0014](../adr/0014-sala-de-leitura.md)
  (a sala espera a ativação); [plano de 26/11/2026 (experiência de leitura)](2026-11-26-experiencia-de-leitura.md)

Documento de projeto desta rodada: como era a passagem de uma obra a outra, o que foi medido e o que mudou. É um
plano com data, não um contrato permanente. O que vale como decisão está no ADR 0015.

## 1. Pedido

"Atualize todo o projeto e melhore a experiência visual do site e ganchos, use a navegação a mais fluída
possível entre os artigos do site. Revise todas as documentações e remova artefatos que sobraram de ajustes
passados revisando histórico do github."

Este plano cobre a navegação e os ganchos de leitura. A atualização das dependências e a revisão da
documentação são commits próprios do mesmo PR.

## 2. Diagnóstico

O site compilado foi aberto no Chromium (Playwright), com movimento reduzido, a 1 440 × 900 e a 390 × 844 px.
Em cada um, medimos o rodapé de um ensaio de cada estrato: a altura e o número de links.

| Ensaio (estrato)                      | Computador         | Celular  | O que oferecia                                   |
| ------------------------------------- | ------------------ | -------- | ------------------------------------------------ |
| "Amostrar é decidir" (teoria)         | 2 019 px, 23 links | 2 886 px | as onze obras do estrato formal, cartões iguais  |
| "Do signo à informação" (filosofia)   | 628 px, 12 links   | 821 px   | os dois ensaios do estrato teórico, sem ordem    |
| "Mudar sem quebrar" (valor, o último) | 233 px, 8 links    | 271 px   | só conceitos e revisões: a ponte acabava em nada |

Problemas, em ordem de peso:

1. **O fim não escolhia.** O fim do ensaio teórico mostrava onze alternativas iguais. Pela lei de Hick-Hyman,
   o tempo de decisão cresce com log₂(n + 1). Além disso, nada dizia por que ler uma e não outra.
2. **O último estrato era um beco.** Quem chegava ao fim da ponte não tinha para onde seguir.
3. **A passagem era um corte.** Cada clique esperava a rede e terminava num esmaecimento da página inteira. O
   título escolhido sumia e reaparecia em outro lugar.
4. **A transição falhava às vezes.** Os testes da sala de leitura toleravam o erro "Transition was aborted
   because of invalid state. ViewTransition opt-in disabled", que se reproduzia no `main` sem a sala (5 de 8
   cliques do ensaio ao início). A causa estava aberta.

## 3. O que mudou

O detalhe está no ADR 0015. Em resumo:

1. **Uma próxima leitura** (`src/core/reading/continuation.ts`, puro). No estrato seguinte da ponte, a obra
   mais próxima pelo conceito: média do melhor par da similaridade de Lin. Ela vem com o motivo, por exemplo
   "Conceitos próximos: Capacidade de canal e Informação mútua". Seguem até três obras próximas de qualquer
   estrato. No fim da ponte, o bloco diz que ela termina ali.
2. **O caminho de leitura** (`ReadingPath.astro`). O ensaio diz a sua posição ("Ensaio 3 de 8 na ponte") e
   oferece o anterior e o seguinte, com `rel="prev"` e `rel="next"`. O último ensaio oferece recomeçar.
3. **O título viaja** (transições de vista entre documentos). O cabeçalho de uma obra sempre leva o seu nome
   de morfose. Um título de lista o leva só sob o ponteiro ou o foco. Por isso só o título que o leitor segue
   vira o cabeçalho da página nova. Trocar de idioma transforma o cabeçalho na sua tradução.
4. **A página seguinte já está pronta.** Regras de especulação (`moderate`) pré-renderizam as páginas do site.
   A sala de leitura não começa enquanto a página está só pré-renderizada.

### 3.1 A transição que falhava

A investigação seguiu o código do Chromium (`view_transition_supplement.cc`, `style_engine.cc`,
`page_animator.cc`):

- A adesão da página nova (`@view-transition { navigation: auto }`) é lida quando o `<body>` é inserido.
- Ela é consultada ao revelar a página, no primeiro quadro, antes do cálculo de estilo desse quadro.
- As folhas do site vêm no fim do `<head>`, depois do script clássico das preferências, e o analisador não
  espera por elas. Então o `<body>` era inserido antes de elas chegarem.
- Se nenhum cálculo de estilo ocorria entre a chegada e a revelação, valia a adesão vazia de antes. Nos casos
  que falharam, as duas folhas já estavam carregadas ao revelar a página, mas a adesão era a antiga.

A medição usou o Chrome 153.0.8010.12 (headless shell do Playwright). Em cada navegação do índice ao ensaio, o
ponteiro pousava sobre o link antes do clique:

| Condição                                                       | Sem transição         |
| -------------------------------------------------------------- | --------------------- |
| Regra na folha, com regras de especulação, pausa de 0,25–1,5 s | 4 de 34               |
| Regra na folha, sem regras de especulação, pausa de 1,5 s      | 12 de 40              |
| Regra na folha, sem pausa                                      | 0 de 12               |
| Regra em linha, sem regras de especulação, pausa de 1,5 s      | 0 de 24 (contra 5/24) |

A última linha veio da mesma execução que a série de 5 de 24 com a regra só na folha. Pelo teste exato de
Fisher unilateral, p ≈ 0,025. Combinado com o mecanismo lido no código, o resultado basta. A pré-renderização
não era a causa: `activationStart` foi 0 em todas as navegações, e tirar as regras de especulação aumentou as
falhas.

A correção põe a regra num `<style>` em linha, logo depois da meta de viewport, permitido por hash. Depois
dela, os três testes da sala que toleravam o erro deixaram de tolerá-lo. Eles e os quatro testes de morfose
passaram 42 de 42 vezes (seis repetições), e o e2e de navegação e da sala, 395 de 395.

### 3.2 O nome que a rolagem dava e o Chromium não via

A primeira versão dava o nome de morfose por uma animação guiada pela rolagem (`animation-timeline: view()`),
para que só títulos visíveis tivessem nome. A sonda mostrou que o Chromium não captura esse nome em nenhuma
das duas fotos. A transição corria só com `root` e `site-header`. Um nome estático é capturado, e um nome dado
pela Web Animations API também. Os papéis (`heading`, `title`) substituíram a visibilidade.

### 3.3 Voltar

O Playwright lança o Chromium com `--disable-back-forward-cache`, e o headless shell não restaura páginas do
cache nem sem essa opção (motivo "masked"). A volta foi medida com o Chromium 153 completo, no modo headless
novo e com o cache ligado. Em 6 de 6 voltas, pelo ponteiro e pelo teclado, o índice voltou do cache com o
foco no link seguido, e o cabeçalho do ensaio voltou ao lugar do título na lista. Sem o cache, a página
recarrega, o foco não volta, e a volta só esmaece.

O CI instala só o headless shell (`--only-shell`), por isso o e2e não verifica a volta.

## 4. Depois

As mesmas páginas, medidas do mesmo modo:

| Ensaio (estrato)        | Computador, antes → depois      | Celular, antes → depois |
| ----------------------- | ------------------------------- | ----------------------- |
| "Amostrar é decidir"    | 2 019 → 1 134 px; 23 → 18 links | 2 886 → 1 351 px        |
| "Do signo à informação" | 628 → 1 100 px; 12 → 16 links   | 821 → 1 139 px          |
| "Mudar sem quebrar"     | 233 → 877 px; 8 → 13 links      | 271 → 1 006 px          |

O fim do ensaio teórico ficou 44 % mais curto no computador e 53 % no celular, com uma escolha em destaque no
lugar de onze. Os outros dois cresceram porque ganharam o que lhes faltava: uma próxima leitura com motivo,
obras próximas e o caminho. O último ensaio deixou de ser um beco. Os links a mais são do caminho e das obras
próximas. Todo fim de ensaio tem agora a mesma forma: uma próxima leitura, até três obras próximas e o
caminho.

## 5. Perguntas abertas

- **Volta sem cache.** Parear pelo endereço em `pageswap` e `pagereveal` daria a morfose também sem o cache,
  mas exige um script que bloqueie a renderização no `<head>` (ADR 0015, alternativas rejeitadas). Vale o
  custo?
- **Guardar a elegibilidade para o cache.** Um teste que exigisse `persisted` ao voltar pegaria um ouvinte de
  `unload` ou outra coisa que tire as páginas do cache. Ele precisa do Chromium completo no CI.
- **Medir o efeito.** O site não coleta dados de uso. Se um dia coletar, a taxa de cliques na próxima leitura
  contra a das obras próximas diria se a escolha do topo acerta.
