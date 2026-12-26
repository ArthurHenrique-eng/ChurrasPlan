---
version: 1
slug: "frontend-index-html"
primary_target: "FrontEnd/index.html"
related_targets: ["FrontEnd/resultado.html","FrontEnd/codigo-aberto.html","FrontEnd/parceiros.html"]
---

# Superfície: site inteiro do ChurrasPlan (início como alvo principal)

Escopo: redesign geral das 35 páginas de `FrontEnd/` no design system "Padrão 3d", substituindo o "Brasa". Modos: Persuade no início, planos e parceiros; Operate no planejador, resultado, conta, parceiro, profissional, operação e admin; Read nos guias e páginas legais.

Público e tarefa: organizador que quer saber quanto comprar para N pessoas e quanto custa; no app, montar e rever o plano; nos painéis, operar catálogo e contas.

Prova disponível: o cálculo real (mesma regra do backend, exemplo rotulado como estimativa), com a regra de cada item escrita na tela; guias de quantidade. Sem depoimentos nem números de uso.

Restrições: preservar ids, `name`, `data-*`, textos dos E2E, rotas e ordem dos scripts; CSP sem script inline; sem pré-carga de fonte; conteúdo montado por script com altura reservada.

Momento memorável: na home, cada quantidade aparece com a própria conta escrita (12 adultos × 0,40 kg + 2 crianças × 0,20 kg = 5,2 kg) e a conta se reescreve quando a turma muda; no resultado, as quantidades do plano aparecem como volumes isométricos.

Rodada de composição da home (30/11/2026): o Arthur pediu outras propostas para a primeira tela e escolheu a C, "A conta à mostra", entre A "A sua turma na escala" e B "A primeira pergunta". Ela substitui a hero dividida (texto à esquerda, diagrama à direita).

## Direction contract

THESIS: A conta à mostra. A home responde "quanto comprar" com a conta já feita e escrita, item por item, numa folha que se reescreve quando a turma muda; o título promete menos conta e a página entrega a conta pronta. Recusa a hero de foto de picanha com formulário ao lado, a calculadora de caixa preta que só mostra totais, três cards de benefício e depoimentos.

OWN-WORLD: Padrão 3d fixado pelo Arthur: fundo neutro quente #F8F5F0 (escuro #171614), superfícies #FFFDF9 e #FFFFFF, acento terracota #A64B32 só em ação, link, seleção e foco ("Reserve `marca-acento` para ações primárias, links, indicadores selecionados e pequenos pontos de foco", README do Padrão 3d). Uma só família, a Archivo: títulos em 700 e largura 112,5%, interface e números tabulares na largura normal. Controles com raio 6, cards 10, contêineres 16, sombras macias em duas camadas no tema claro (no escuro, a profundidade vem da superfície elevada e do contorno de 1 px), divisórias de 1 px. Assinatura: volumes isométricos em acento, tinta e superfície sobre uma linha de base; na home, em miniatura, um por linha da folha, todos na mesma escala.

STORY: O visitante vê quanto comprar para a turma dele e de onde vem cada número, confere a conta com os próprios números, acredita porque ela muda quando ele muda a turma e começa o plano completo.

FIRST VIEWPORT: No computador, o título (display, Archivo 700 largura 112,5%) à esquerda e uma frase à direita, acima de uma folha elevada (superfície elevada, raio 16, sombra 2) na largura do conteúdo. Cabeça da folha: "A conta para N pessoas" em Archivo 700 e os seletores de adultos e crianças. Quatro linhas (carne, bebidas, carvão, gelo), cada uma com um volume isométrico pequeno na mesma escala, o nome do item, a regra escrita com os números da turma em destaque tabular e o total à direita. Pé da folha: a nota das regras (almoço de 4 horas, perfil normal) e o botão "Planejar para N pessoas", que leva a contagem ao planejador. A 1440 × 900 a primeira tela mostra o título e a folha inteira, botão incluído; a seção seguinte começa logo abaixo, no ritmo de seções da home (96 px), sem espremer o respiro para aparecer na dobra. No celular, a regra vai em versão curta para baixo de cada total, a nota fica em duas linhas e o botão fecha a folha ainda na primeira tela (390 × 844); com planejamento em andamento, o atalho "Continuar planejamento" ocupa o lugar da nota. Na primeira visita, o aviso de métricas entra no fluxo logo abaixo da folha, em qualquer largura, e nunca a cobre.

FORM: livro-caixa (a conta à mostra), posição 1 de 7 na lista ordenada, seed:08cd19718b120adb (sorteio degradado: serviço de sorteio indisponível, sem desafiantes). Interação-assinatura: a folha responde ao seletor; nos botões de mais e menos, os números da regra e os totais trocam no lugar, sem deslocar a linha, e o volume de cada linha cresce ou encolhe em 200 ms com desaceleração; valor digitado reescreve sem animar; ao aparecer, os volumes sobem uma vez em 360 ms; tudo desligado em prefers-reduced-motion. O diagrama volumétrico grande continua no resultado, desenhado a partir do plano calculado.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
