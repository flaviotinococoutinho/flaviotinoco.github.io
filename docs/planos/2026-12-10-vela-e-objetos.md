# A vela e os objetos da sala sobre objetos reais — 10/12/2026

- Status: executado (no [PR #65](https://github.com/flaviotinococoutinho/flaviotinoco.github.io/pull/65))
- Autor: Flávio Tinoco (execução assistida por IA, Claude)
- Relacionados: [ADR 0014](../adr/0014-sala-de-leitura.md), decisão 20; [plano de 30/11/2026 (direção de
  arte)](2026-11-30-direcao-de-arte.md)

Documento de projeto desta rodada: o que estava fraco na sala de leitura, as referências usadas e o que mudou.
É um plano com data, não um contrato permanente; o que vale como decisão está no ADR 0014.

## 1. Pedido

"Imagem da vela e itens gráficos estão precários. Use referências externas, shapes e texturas definidas.
Dedique nisso e na experiência visual do site."

## 2. Diagnóstico

A sala foi renderizada no Chromium com WebGL por software, preferência `room: on`, em tema claro e escuro, a
1 920 × 1 080, com recortes ampliados da vela, da estante, da pilha sobre a mesa e da janela.

| Peça    | Como estava                                                                                                                                                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vela    | Um cilindro de borda ondulada sobre um disco liso: um escorrido mal se via, não havia copo em volta do pavio nem castiçal reconhecível; pavio reto, chama de uma cor só |
| Livros  | Caixas de cor chapada com duas faixas claras: sem pastas, sem lombada arredondada, sem sinal de encadernação; no tema escuro, parte das capas ficava cinza e pálida     |
| Pilha   | Blocos com o miolo branco liso, e o simplexo do estrato como um triângulo chato cor de latão                                                                            |
| Madeira | Listras de ruído, sem anéis de crescimento                                                                                                                              |
| Janela  | Um caixilho chapado na parede, sem profundidade; atrás do vidro, só a chuva sobre um céu liso                                                                           |

## 3. Referências

- **Castiçal.** Castiçal de estanho de Ostrander & Norris (Nova York, 1848–50, Brooklyn Museum): prato de borda
  enrolada, haste com nó, bocal com arandela, alça em anel.
- **Chama.** Michael Faraday, _The Chemical History of a Candle_ (1861): as zonas da chama (base azul, zona
  escura de vapor, zona luminosa de fuligem incandescente, ponta e manto).
- **Cera translúcida.** Barré-Brisebois & Bouchard, "Approximating translucency for a fast, cheap and
  convincing subsurface scattering look", GDC 2011.
- **Madeira.** Liu, Dong, Hašan & Marschner, "Simulating the structure and texture of solid wood", _ACM TOG_
  35(6), 2016.
- **Janela recuada.** van Dongen, "Interior mapping", CGI 2008.
- **Luz.** Walter, Marschner, Li & Torrance, "Microfacet models for refraction through rough surfaces", EGSR
  2007 (GGX); Karis, "Real shading in Unreal Engine 4", SIGGRAPH 2013 (luz de área pela rugosidade);
  Mikkelsen, "Bump mapping unparametrized surfaces on the GPU", 2010; Khronos, _PBR Neutral_ (2024), o ombro
  dos realces.
- **Encadernação.** Capa dura de pastas e lombada arredondada; couro com nervos sobre os cordões e filetes
  dourados; tecido com filetes na cabeça e no pé (vocabulário de encadernação manual).

## 4. O que mudou

O detalhe está na decisão 20 do ADR 0014. Em resumo:

1. **A vela.**
   - Ela fica num castiçal de latão torneado.
   - A cera é moldada no _shader_ de vértices: um copo com entalhe e escorridos estratificados que terminam em
     gota, aparecem conforme a vela queima e são consumidos.
   - Cada pixel é sombreado com a normal do próprio perfil, com cavidade nas dobras, e a cera tem
     translucidez no topo.
   - O pavio é curvo, com brasa, e a chama tem as zonas de Faraday.
2. **Os livros** são de capa dura, com couro ou tecido, nervos, filetes, cabeça e pé gastos e corte dourado.
   Os laboratórios são cadernos com etiqueta. A cor do tecido vem do matiz do estrato e da luminosidade da
   madeira, em OKLCH (`clothOf`).
3. **A madeira** é maciça, com anéis, lenho inicial e tardio e fibra.
4. **A janela** é de guilhotina, recuada na parede, com a paralaxe do vão. Atrás dela ficam as casas do outro
   lado da rua e os postes acesos à noite, e a vela se reflete no vidro.
5. **A luz** é GGX com Smith e Schlick, a janela é tratada como área e os metais refletem um ambiente
   analítico. O relevo vem das derivadas em espaço de tela.
6. **O peso** se mantém sem subir o teto de 140 KiB: o GLSL é minificado na compilação
   (`src/adapters/astro/glsl.ts`), com a lei "mesmos tokens, mesma ordem" testada com fast-check.

## 5. Verificação

- Unidade:
  - `clothOf` e as conversões OKLCH ↔ sRGB (ida e volta, gamut);
  - o minificador de GLSL (tokens e diretivas preservados, sem fusão de operadores, placeholders intactos).
- `pnpm check`, `pnpm build`, `check:links`, `check:budgets` (cena em 139,8 KiB, teto de 140) e `check:robots`.
- e2e completo, na primeira compilação (só `astro build`, sem o índice do Pagefind): 2 418 testes passaram.
  Falharam três da paleta de comandos, que precisam do índice e passam com `pnpm build`, e um da sala, o do
  clique no livro.
- A falha da sala era um defeito, não acaso:
  - O teste não falhou sozinho (2 de 2), nem com o arquivo repetido duas vezes em paralelo (104 de 104).
  - Sintoma: o livro tinha nome, o clique não abria nada, e o rótulo sumia.
  - Causa: o clique testava de novo o acerto, com a câmera daquele instante. A sala se move sob a mão parada.
    O olho acompanha a mão por mais um instante (até 4 cm, cerca de 12 px na estante); um governador esgotado
    aquieta a sala e devolve o olho ao lugar. Um livro escolhido na borda escorregava de sob o ponteiro.
  - Reprodução determinística: nomear um livro na borda de cima com a sala parada (movimento reduzido), soltar
    a sala e clicar sem mover a mão. Falhou 2 de 2 com o código antigo.
  - Correção: o livro é escolhido onde a mão se move e continua escolhido enquanto ela repousa; o clique abre
    o livro nomeado. Depois de uma rolagem vale o livro sob a mão no quadro seguinte. A reprodução virou teste
    em `tests/e2e/room.spec.ts` (ADR 0014, decisão 16).
- O teste de ida e volta OKLCH → sRGB falhou numa semente (erro de 1,000000000000001 × 10⁻⁶ contra o limite
  de 10⁻⁶):
  - As inversas de Ottosson publicadas têm dez dígitos. A ida e volta erra cerca de 10⁻⁷ em luz linear, e o
    trecho linear da codificação sRGB multiplica isso por 12,92.
  - Agora as inversas são calculadas das matrizes diretas, e as duas direções são inversas até o
    arredondamento (cerca de 10⁻¹² numa grade de 636 mil cores).
  - O que resta é a emenda da própria função de transferência: os dois trechos se encontram com 3 × 10⁻⁸
    de folga em 0,04045 (IEC 61966-2-1).
  - O limite do teste passou a 10⁻⁷, dez vezes mais estreito que antes.

## 6. Pendências para o autor

1. Ver a sala numa placa gráfica real, em claro e escuro, e dizer o que mudar na vela, nas capas e na janela.
2. Dizer se as casas do outro lado da rua ficam: elas dão profundidade à janela, mas são o único elemento da
   sala que não vem do acervo nem da leitura.
