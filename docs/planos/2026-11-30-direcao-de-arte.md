# Direção de arte: um só objeto por trás de todas as imagens — 30/11/2026

- Status: executado e mesclado ([PR #64](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/64), 30/11/2026)
- Autor: Flávio Tinoco (execução assistida por IA, Claude)
- Relacionados: [plano de 28/11/2026 (arte e experiência)](2026-11-28-arte-e-experiencia.md);
  [ADR 0014](../adr/0014-sala-de-leitura.md) (sala de leitura)

Documento de projeto desta rodada: a crítica das imagens e das artes dinâmicas do site, o conceito que passou a
uni-las e o que mudou em cada peça. É um plano com data, não um contrato permanente.

## 1. Pedido

"Melhore totalmente os modelos de imagens e artes dinâmicas do site, atue como um bom artista técnico e um ótimo
artista crítico de conceito artístico."

As peças em questão:

- **Imagens geradas:** os cartões de compartilhamento (`og:image`) e as miniaturas dos laboratórios.
- **Artes dinâmicas:** a cena da ponte na página inicial, a sala de leitura em three.js, os gráficos dos
  laboratórios e o mapa da ontologia.

## 2. Método

Cada peça foi renderizada no Chromium, em tema claro e escuro, a 1 440 × 900, 390 × 844 e 2 200 × 1 100. A sala foi
renderizada com WebGL por software e a preferência `room: on`, porque o modo automático a desliga nesse renderizador.
Os cartões foram vistos nos PNG da compilação. A crítica seguiu duas perguntas:

- **Conceito:** a imagem diz o que o site diz?
- **Técnica:** ela é bem executada (traço, valor, cor, composição) em todo tamanho em que aparece?

## 3. Crítica

| Peça                    | Conceito                                                                                                                                                                                                                                                       | Técnica                                                                                                                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ponte (página inicial)  | Quatro figuras soltas (ponto, segmento, triângulo, tetraedro) sobre uma linha pontilhada. O texto diz "cada passo acrescenta uma dimensão de determinação", mas o desenho não mostra acréscimo: as quatro figuras não têm relação entre si.                    | Paralaxe na rolagem: as camadas sobem e descem sem informar nada, contra o princípio de 26/11 ("movimento só quando informa"). A cena ocupava 46 rem, desalinhada das quatro colunas dos passos logo abaixo.                     |
| Cartões                 | Um bloco de texto que repete o que a plataforma já imprime ao lado da imagem (título e descrição). A identidade visual se resumia a uma faixa de 14 px. O cartão ainda dizia "Passagem de Formal para Valor", vocabulário interno retirado do ensaio em 26/11. | O cartão do site cortava a descrição no meio de uma lista ("com teoria da…"). A miniatura do laboratório era ampliada duas vezes com o traço junto, e as linhas engrossavam.                                                     |
| Miniaturas              | —                                                                                                                                                                                                                                                              | A do mapa logístico era um emaranhado: 24 iterações caóticas (r = 3,7) em traço grosso de cor, sobre a parábola tracejada. O sujeito do desenho (o mapa) ficava em segundo plano. O traço engrossava com a largura da miniatura. |
| Sala de leitura         | A sala e a sua narrativa (estante = acervo, vela = relógio de leitura) se sustentam.                                                                                                                                                                           | A luz era plana: com ambiente 0,6 e a janela quase sem queda, tudo virava um marrom uniforme. A faixa no topo, a vista mais comum, parecia "sopa marrom". À noite, um véu escuro.                                                |
| Gráficos dos labs, mapa | Corretos.                                                                                                                                                                                                                                                      | O texto dos eixos muda de tamanho com a largura de cada gráfico (o SVG escala com o `viewBox`). O mapa da ontologia é denso demais para rótulos legíveis. Ficam para o autor (seção 6).                                          |

## 4. O conceito: toda obra é uma face do mesmo tetraedro

O site já tinha o símbolo certo: os quatro estratos como simplexos de dimensão 0 a 3. Faltava a relação entre eles.
Na matemática, o k-simplexo se constrói do anterior por um cone: acrescenta-se um vértice e liga-se esse vértice a
todos os anteriores. Assim, Δ⁰ ⊂ Δ¹ ⊂ Δ² ⊂ Δ³. A ponte do site é exatamente isso.

| Passo     | O que constrói                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------ |
| Filosofia | Um ponto.                                                                                              |
| Teoria    | Liga o ponto a um segundo vértice: um segmento.                                                        |
| Formal    | Fecha um triângulo no chão.                                                                            |
| Valor     | Ergue o quarto vértice: o primeiro sólido. O que era planta vira volume, "o artefato sólido" do texto. |

`src/core/chrome/plate.ts` desenha essa construção como uma prancha técnica:

- **Projeção:** ortogonal, a axonometria da ilustração técnica (ISO 5456-3), em que paralelas continuam paralelas.
- **Visibilidade:** só o sólido oculta. A aresta que ele esconde sai tracejada (teste de face de costas sobre as
  normais externas).
- **Sombreamento:** pela lei do cosseno de Lambert, com luz de cima e da esquerda, a convenção do desenho técnico.
- **Cor por nascimento:** cada elemento guarda a cor do estrato em que nasceu. A aresta herda o estrato do vértice mais
  novo, e a face o do mais novo dos três. Por isso o sólido final carrega a história da construção: o ponto da
  filosofia, a aresta da teoria, as arestas e a face do formal, o vértice e as faces do valor.
- **O que falta construir:** linhas de construção tracejadas, finas, na cor das réguas.

## 5. O que mudou, peça por peça

| Peça            | Mudança                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ponte           | `BridgePlate.astro`: quatro quadros do mesmo tetraedro, um sobre cada passo e na largura das quatro colunas. Saíram a linha pontilhada e a paralaxe (`ft-depth-scene`, as regras `[data-depth]`). Entrou `<ft-bridge-plate>`: com movimento permitido, os quadros giram 36° ao todo enquanto a ponte atravessa a tela, redesenhados pela mesma função pura. Ver uma projeção girar é como o olho recupera a profundidade (efeito cinético de profundidade, Wallach e O'Connell, 1953): os três primeiros quadros giram rentes ao chão, e o último gira como sólido. O giro segue a rolagem e volta com ela. Com movimento reduzido, nada roda.                       |
| Estratos        | O emblema de cada página de estrato passou a ser o seu quadro da ponte, visto como na página inicial (`StratumPlate.astro`), no lugar do glifo ampliado. O rótulo por extenso continua logo abaixo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Cartões         | Cada cartão de ensaio desenha a prancha construída até o seu estrato, com as linhas de construção do resto. A vista vem de um hash FNV-1a da `translationKey`: a mesma obra tem o mesmo cartão nas duas línguas, e cada obra tem o seu. O cartão do site desenha o sólido completo, e o de laboratório, a sua miniatura. Saiu a "passagem". O título encolhe com o comprimento (64, 56 ou 48 px). A descrição é cortada no fim de uma oração (vírgula, ponto e vírgula, dois-pontos, travessão, "e", "ou"). O cartão do site não repete a descrição, que a plataforma já imprime.                                                                                    |
| Miniaturas      | O traço fica em px de tela em qualquer largura (`vector-effect: non-scaling-stroke`). No cartão, o traço é dividido pela escala do desenho. O mapa logístico foi redesenhado: a parábola (o sujeito) na cor do estrato, y = x como referência e uma órbita em r = 3,2 que sobe um degrau e assenta no ciclo de período 2, um retângulo. É a primeira duplicação da rota para o caos, legível no tamanho de um ladrilho.                                                                                                                                                                                                                                              |
| Sala de leitura | **Luz com direção e lugar.** De dia, a janela é a luz principal e cai pela sala, como nos interiores de Hammershøi. A vela é um acento quente com poça própria, como em Georges de La Tour. Os números: ambiente de 0,6 para 0,42; queda da janela de 0,12 para 0,45 por m²; vela com alcance de 1,6 para 0,9 por m². **Curva de tom:** um "ombro" só nos realces (o da Khronos PBR Neutral, 2024): abaixo do joelho a cor sai como acesa, e acima dele o canal mais claro se curva até o branco, com o tom preservado. A curva ACES, testada antes, esmagava a sala noturna em preto. **Vidro:** volta ao brilho de uma vidraça, separado da luz que lança na sala. |

## 6. O que ficou para o autor

1. **O texto dos gráficos dos laboratórios.** Ele muda de tamanho com a largura de cada gráfico, porque o SVG escala
   com o `viewBox`. A correção é desenhar cada gráfico na sua largura real em px, medida pelo `ResizeObserver`, e
   tocaria os oito laboratórios. É uma rodada própria.
2. **O mapa da ontologia.** Tem densidade alta demais para rótulos legíveis no tamanho atual. Agrupar as arestas
   (_edge bundling_) ou mostrar rótulos só na vizinhança do conceito em foco são decisões de leitura do mapa, não de
   arte.
3. **A sala numa placa gráfica real.** As capturas foram feitas com WebGL por software. A poça da vela e a queda da
   janela merecem um olhar num aparelho de verdade (ADR 0014, item 4 da revisão).

## 7. Como fica guardado

- **`tests/unit/chrome/plate.test.ts`** (fast-check), para toda vista que uma obra pode ter e todo ângulo do giro:
  - quantos vértices, arestas e linhas de construção cada dimensão tem;
  - a cor de nascimento de cada elemento;
  - nada oculto abaixo do sólido, e só a aresta de trás (nunca a da teoria) oculta nele;
  - a ordem de pintura de trás para a frente;
  - nenhum par de vértices a menos de um quarto de aresta;
  - coordenadas finitas;
  - o giro limitado, monótono e em repouso no centro.
- **`tests/unit/chrome/card.test.ts`:** a prancha usa as cores dos estratos já construídos e as linhas de construção
  do resto; o mesmo cartão sai para a mesma obra; a miniatura mantém o traço em qualquer tamanho; o corte acontece no
  fim da oração; o título é monótono no comprimento.
- **`tests/e2e/plate.spec.ts`:**
  - a ponte tem quatro quadros com 1 a 4 vértices construídos, e só o último é sólido;
  - com movimento, os quadros giram com a rolagem e voltam com ela;
  - com movimento reduzido, nada muda;
  - cada página de estrato mostra o seu quadro.

## Referências

- COXETER, H. S. M. _Regular polytopes_. 3. ed. Nova York: Dover, 1973. (O simplexo como cone sobre o anterior.)
- INTERNATIONAL ORGANIZATION FOR STANDARDIZATION. _ISO 5456-3: Technical drawings — Projection methods — Part 3:
  Axonometric representations_. Genebra: ISO, 1996.
- KHRONOS GROUP. _PBR Neutral tone mapping_. 2024.
- NARKOWICZ, K. _ACES filmic tone mapping curve_. 2015.
- WALLACH, H.; O'CONNELL, D. N. The kinetic depth effect. _Journal of Experimental Psychology_, v. 45, n. 4,
  p. 205–217, 1953.
