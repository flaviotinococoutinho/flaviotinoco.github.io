# ADR 0015 — Navegação entre obras: continuação, caminho, morfose do título e pré-renderização

- **Estado:** Aceito
- **Data:** 2026-12-10
- **Escopo:** `src/core/reading/continuation.ts`, `src/core/chrome/transition.ts`,
  `src/adapters/astro/navigation.ts`, `src/components/reading/{end.ts,Continuation.astro,ReadingPath.astro}`,
  `src/views/EssayView.astro`, as listas de obras (índices, estrato, início, conceitos, obras relacionadas),
  `src/layouts/BaseLayout.astro`, `src/pages/404.astro`, `src/styles/motion.css`,
  `src/islands/elements/ft-reading-room.ts`, `tests/unit/reading/continuation.test.ts`,
  `tests/unit/chrome/transition.test.ts`, `tests/e2e/navigation.spec.ts`
- **Relacionados:** ADR 0001 (núcleo funcional); ADR 0006 (níveis e ligações); ADR 0009 (moldura sob demanda e
  orçamento de HTML); ADR 0014 (sala de leitura); [plano de 10/12/2026](../planos/2026-12-10-navegacao-entre-obras.md)

## Contexto

O fim de um ensaio é o momento de maior intenção de continuar lendo, e o site o gastava de dois modos opostos:

- **Excesso.** Depois de um ensaio do estrato teórico, o rodapé listava todas as obras do estrato seguinte como
  cartões iguais: onze cartões, 23 links, 2 019 px de altura no computador e 2 886 px no celular. O tempo de
  decisão cresce com o número de alternativas igualmente prováveis (Hick, 1952; Hyman, 1953:
  T = a + b·log₂(n + 1)). Um conjunto grande e indiferenciado também reduz a chance de escolher qualquer uma
  (Iyengar & Lepper, 2000). A meta-análise de Scheibehenne, Greifeneder & Todd (2010) mostra que o efeito
  depende de quanto as opções se distinguem; o rodapé não as distinguia.
- **Falta.** O ensaio do último estrato terminava sem ponte: só conceitos e revisões.

Entre páginas, a navegação era um esmaecimento da página inteira, depois de esperar a rede a cada clique. O
título que o leitor acabou de escolher desaparecia e reaparecia em outro lugar e em outro tamanho.

## Decisão

1. **O fim do ensaio conduz** (`continuation`, puro). A próxima leitura é **uma** só. No estrato a que o
   ensaio leva (`bridgeTarget`), ela é o ensaio mais próximo pelo conceito; não havendo ensaio, o laboratório
   mais próximo. A proximidade é a média do melhor par (BMA) da similaridade de Lin entre os conjuntos de
   conceitos, a mesma medida das obras relacionadas dos laboratórios (ADR 0006). Os empates se desfazem pela
   data e depois pela chave, de modo que o bloco é função do acervo e não da ordem em que a camada de conteúdo
   o devolve.

   O cartão da próxima leitura mostra:
   - o estrato, com símbolo e rótulo;
   - o título, a descrição, a forma e o tempo de leitura;
   - o motivo da proximidade: os conceitos em comum ou o par de conceitos mais próximo.

   Seguem até três obras próximas de qualquer estrato, com seus motivos, e um link para o estrato inteiro
   quando ele tem mais obras. No fim da ponte o bloco diz que ela termina ali e lista só as obras próximas.

2. **O caminho de leitura** (`readingPath`, `placeOnPath`, puros) é a ordem de quem quer ler tudo: os ensaios
   pela ordem da ponte, depois do mais antigo ao mais novo, depois pela chave. Os laboratórios ficam fora dele,
   porque cada um pertence aos ensaios que o usam.
   - O ensaio diz sua posição ("Ensaio 3 de 8 na ponte"), com uma trilha de segmentos decorativa.
   - O anterior e o seguinte são links com `rel="prev"` e `rel="next"`.
   - No primeiro ensaio, o lugar do anterior vai ao índice; o último oferece recomeçar a ponte.
   - Uma posição visível rumo a uma meta aumenta a disposição de continuar (gradiente de meta: Hull, 1932;
     Kivetz, Urminsky & Zheng, 2006).
3. **O título viaja até a página** (transições de vista entre documentos, CSS View Transitions 2).
   - **Adesão em linha.** A regra `@view-transition { navigation: auto }` vai num `<style>` logo depois da meta
     de viewport, em toda página (o `BaseLayout` e a 404). A política de segurança a permite pelo seu hash
     sha256 (`viewTransitionStyle`, `src/adapters/astro/navigation.ts`). Na folha externa, onde estava antes,
     ela falhava de vez em quando:
     - O Chromium lê a adesão da página nova quando o `<body>` é inserido
       (`ViewTransitionSupplement::WillInsertBody`). Ele a consulta ao revelar a página, no primeiro quadro,
       antes do cálculo de estilo desse quadro (`PageAnimator`).
     - As folhas do site vêm no fim do `<head>`, depois de um script clássico em linha, e o analisador não
       espera por elas. Por isso o `<body>` era inserido antes de elas chegarem. Se nenhum cálculo de estilo
       ocorria entre a chegada e a revelação, valia a adesão de antes das folhas. O navegador então descartava
       a transição ("ViewTransition opt-in disabled"; no console, "Transition was aborted because of invalid
       state").
     - Medido no Chrome 153 (Playwright), do índice ao ensaio, com o clique depois de uma pausa do ponteiro
       sobre o link. Com a regra na folha, 16 de 74 navegações ficaram sem transição, com e sem as regras de
       especulação. Com a regra em linha, nenhuma de 24, contra 5 de 24 na mesma execução com a regra só na
       folha. Sem a pausa a falha não apareceu (0 de 12). A pré-renderização não era a causa: `activationStart`
       foi 0 em todas as navegações.
     - Um `<style>` em linha anterior ao `<body>` já está ativo quando o `<body>` é inserido, e isso não
       depende da rede. O e2e da sala de leitura tolerava esse erro em três testes; a tolerância saiu.
   - **Nome por papel.** Cada obra tem um nome de morfose, `vt-<forma>-<chave de tradução>` (`morphName`).
     Quem o leva tem um papel (`morphAttributes`):
     - o **cabeçalho** da página da obra (`data-morph="heading"`) leva o nome sempre;
     - um **título** numa lista (`data-morph="title"`) leva o nome só enquanto o leitor o segue: com o
       ponteiro sobre ele ou com o foco no seu link.

     Assim, na foto da página antiga, o nome está só no título que o leitor clicou ou ativou pelo teclado, e
     esse título vira o cabeçalho da página nova. Se o leitor sai por outro link (o menu do site, outro
     título), o cabeçalho da página nova não tem par e esmaece com ela. Ele não voa até o lugar onde o título
     está listado. A chave de tradução é a mesma nas duas línguas, então trocar de idioma transforma o
     cabeçalho na sua tradução.

   - **Por que não pela rolagem.** A primeira versão dava o nome por uma animação guiada pela rolagem
     (`animation-timeline: view()`), para que só um título visível tivesse nome. O Chromium não captura um nome
     dado assim em nenhuma das duas fotos: a transição corria sem o grupo do título. Um nome estático, ou dado
     pela Web Animations API, é capturado. O papel substitui a visibilidade. Um título só tem nome sob o
     ponteiro ou o foco, isto é, na tela. O cabeçalho tem nome também quando a rolagem o tirou da tela. Por
     isso, ao trocar de idioma no meio do ensaio, o cabeçalho novo chega do alto, de onde o antigo estava.
   - **Voltar.** Com o cache de páginas (bfcache), a lista volta como estava e com o foco no link que o leitor
     seguiu. Então o cabeçalho volta ao lugar do título na lista. Medido no Chromium 153 completo, no modo
     headless novo e com o cache ligado: 6 de 6 voltas, pelo ponteiro e pelo teclado. Sem o cache, a página
     recarrega, o foco não volta, e a volta só esmaece. O e2e não verifica a volta. O Playwright desliga o
     cache, e o headless shell do CI não restaura páginas dele nem com o cache ligado.
   - **Unicidade.** Um nome repetido na página cancela a transição inteira. Por isso o nome só é oferecido
     onde a obra aparece uma vez: as listas por estrato, os índices, a lista "mais recentes" do início, as
     obras de um conceito, a continuação e o caminho. O caminho não repete um nome que a continuação já usa,
     e a frente de "eixos" do início, que pode repetir obras, não recebe nome. Um teste e2e verifica a
     unicidade em todas as páginas.
   - **Uma caixa só.** O elemento nomeado tem de formar uma única caixa: um link ou trecho em linha vira
     `inline-block` (`motion.css`).
4. **A página seguinte já está pronta** (Speculation Rules).
   - **O que entra.** Uma regra de documento pré-renderiza os links para páginas do site: o caminho base
     seguido de qualquer caminho terminado em barra. Ficam de fora os arquivos (feeds, JSON, cartões) e os
     links com `download`, `rel~=nofollow`, `target` ou só fragmento (`NOT_SPECULATED`).
   - **Quando.** A avidez é `moderate`: no computador, 200 ms com o ponteiro sobre o link ou o toque do
     botão; no celular, as heurísticas de viewport do Chrome. O navegador não pré-renderiza com pouca memória,
     com Save-Data ou com economia de energia.
   - **Política de segurança.** As regras são JSON num `<script type="speculationrules">`, permitido pelo seu
     hash sha256, calculado na compilação (`speculationScript`) e inserido na política pelo `BaseLayout`.
     `'inline-speculation-rules'` só cobriria regras inseridas por um script já permitido, e o site não tem
     um. A página 404 não tem as regras.
   - **O que espera a ativação.** Uma página pré-renderizada pode nunca ser vista, então a sala de leitura
     (ADR 0014) não sonda o dispositivo, não baixa a cena e não desenha enquanto `document.prerendering` for
     verdadeiro; ela começa em `prerenderingchange`. O som já só começa num gesto do leitor, e nada mais no
     site tem efeito colateral ao carregar.

## Alternativas rejeitadas

- **Roteador no cliente** (aplicação de página única ou o `<ClientRouter />` do Astro). Exigiria um script
  global além de `registry.ts` e reexecutaria as ilhas a cada troca de página. As transições entre documentos
  dão o mesmo efeito com navegação nativa, histórico, foco e leitores de tela intactos.
- **`<link rel="prefetch">` por link.** Só baixa o HTML, sem renderizar, e teria de ser escrito à mão em cada
  lista.
- **Avidez maior** (`eager`, `immediate`). Gasta rede e memória com páginas que o leitor não abre, e o ganho
  sobre `moderate` é a fração de segundo entre a intenção e o clique.
- **Nomear todo título o tempo todo.** Duas listas da mesma obra numa página cancelariam a transição. Além
  disso, o cabeçalho voaria até a lista mesmo quando o leitor chegou por outro link.
- **Esperar as folhas antes do `<body>`.** Bastaria pôr o script de preferências depois delas, porque um
  script clássico espera as folhas pendentes. Mas isso depende de um efeito colateral do analisador e atrasa
  o script que aplica as preferências antes da primeira pintura.
- **Parear pelo endereço em `pageswap` e `pagereveal`.** Um script nomearia, na página antiga, o título cujo
  link leva ao destino. Na página nova, nomearia o título que leva à página de origem
  (`navigation.activation.from`). Isso daria o par também ao voltar sem o cache de páginas e tiraria o nome do
  cabeçalho fora da tela. O problema é que `pagereveal` só chega a tempo num script que bloqueia a
  renderização no `<head>`, e o site não tem script global além de `registry.ts`. Fica como o caminho se a
  volta sem o cache precisar da morfose.
- **Manter a lista do estrato seguinte inteira.** É a sobrecarga de escolha descrita no contexto; a lista
  continua a um clique, na página do estrato.

## Consequências

- O fim de um ensaio teórico passa de onze cartões a um cartão, três obras próximas e a linha do caminho. O
  ensaio do último estrato deixa de ser um beco: leva às obras próximas e ao recomeço da ponte.
- **Custo.** A pré-renderização baixa páginas que talvez não sejam abertas. O custo fica limitado pela avidez
  `moderate`, pelo orçamento de HTML (ADR 0009) e pelos limites do navegador.
- **Suporte.** Navegadores sem transições entre documentos ou sem regras de especulação navegam como antes:
  as duas coisas são aprimoramento progressivo, declarado em CSS e JSON, sem script novo.
- **Testes.** A ordem e a escolha são funções puras com testes de propriedade: totalidade, invariância à
  ordem de entrada, exclusões e o topo k. O e2e verifica:
  - que toda página, a 404 inclusive, declara a adesão em linha e que o navegador a lê
    (`navigation: auto` no CSSOM);
  - que as regras existem, são JSON válido e não violam a política de segurança;
  - que os nomes de morfose são únicos em cada página;
  - que o título seguido vira o cabeçalho, com o ponteiro e com o teclado;
  - que outro link deixa o cabeçalho sem par;
  - que trocar de idioma transforma o cabeçalho na sua tradução;
  - que o fim de cada ensaio tem uma próxima leitura ou diz que a ponte termina.

## Referências

- Hick, W. E. (1952). On the rate of gain of information. _Quarterly Journal of Experimental Psychology_, 4(1), 11–26.
- Hull, C. L. (1932). The goal-gradient hypothesis and maze learning. _Psychological Review_, 39(1), 25–43.
- Hyman, R. (1953). Stimulus information as a determinant of reaction time. _Journal of Experimental Psychology_,
  45(3), 188–196.
- Iyengar, S. S., & Lepper, M. R. (2000). When choice is demotivating: Can one desire too much of a good thing?
  _Journal of Personality and Social Psychology_, 79(6), 995–1006.
- Kivetz, R., Urminsky, O., & Zheng, Y. (2006). The goal-gradient hypothesis resurrected. _Journal of Marketing
  Research_, 43(1), 39–58.
- Scheibehenne, B., Greifeneder, R., & Todd, P. M. (2010). Can there ever be too many options? A meta-analytic
  review of choice overload. _Journal of Consumer Research_, 37(3), 409–425.
- W3C. _CSS View Transitions Module Level 2_ (transições entre documentos, `view-transition-class`).
- WHATWG. _HTML Standard_, "Speculative loading"; WICG. _Speculation Rules_ e _Prerendering Revamped_
  (`document.prerendering`, `prerenderingchange`).
