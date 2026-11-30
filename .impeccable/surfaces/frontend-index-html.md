---
version: 1
slug: "frontend-index-html"
primary_target: "FrontEnd/index.html"
related_targets: ["FrontEnd/resultado.html","FrontEnd/planos.html","FrontEnd/parceiros.html"]
---

# Superfície: site inteiro do ChurrasPlan (início como alvo principal)

Escopo: redesign geral das 35 páginas de `FrontEnd/` no design system "Padrão 3d", substituindo o "Brasa". Modos: Persuade no início, planos e parceiros; Operate no planejador, resultado, conta, parceiro, profissional, operação e admin; Read nos guias e páginas legais.

Público e tarefa: organizador que quer saber quanto comprar para N pessoas e quanto custa; no app, montar e rever o plano; nos painéis, operar catálogo e contas.

Prova disponível: o cálculo real (mesma regra do backend, exemplo rotulado como estimativa), guias de quantidade. Sem depoimentos nem números de uso.

Restrições: preservar ids, `name`, `data-*`, textos dos E2E, rotas e ordem dos scripts; CSP sem script inline; sem pré-carga de fonte; conteúdo montado por script com altura reservada.

Momento memorável: as quantidades do churrasco aparecem como volumes isométricos que crescem com o número de pessoas.

## Direction contract

THESIS: O churrasco medido em volume. A home mostra quanto pesa e ocupa a compra de N pessoas, em blocos isométricos rotulados que mudam com a entrada. Recusa a hero de foto de picanha com formulário ao lado, três cards de benefício e depoimentos.

OWN-WORLD: Padrão 3d fixado pelo Arthur: fundo neutro quente #F8F5F0 (escuro #171614), superfícies #FFFDF9 e #FFFFFF, acento terracota #A64B32 só em ação, link, seleção e foco ("Reserve `marca-acento` para ações primárias, links, indicadores selecionados e pequenos pontos de foco", README do Padrão 3d). Newsreader nos títulos, Inter na interface e nos números tabulares. Controles com raio 6, cards 10, contêineres 16, sombras macias em duas camadas no tema claro (no escuro, a profundidade vem sobretudo da superfície elevada e do contorno de 1 px), divisórias de 1 px. Assinatura: volumes isométricos em acento, tinta e superfície sobre uma linha de base.

STORY: O visitante vê o tamanho real da compra, acredita porque os números respondem ao que ele digita e começa o plano completo.

FIRST VIEWPORT: Coluna esquerda: título em Newsreader (display), uma frase de explicação, seletor de convidados (adultos e crianças) funcionando e o botão "Planejar para N pessoas", que leva a contagem escolhida ao planejador. Coluna direita: diagrama isométrico de carne, bebida, carvão e gelo com kg e litros, recalculado ao vivo, rotulado como estimativa. No celular o diagrama vem logo abaixo do seletor.

FORM: diagrama volumétrico isométrico. seed: none (pinned) — o pedido fixa o mundo ("no design do churrasplan faça um redesign geral deu acordo com o design do claude 'Padrão 3d'"), e o próprio Padrão 3d fixa a forma do 3D que ele admite: "Diagrama volumétrico | Camadas, relações, componentes e processos são a mensagem | Rotular partes, preservar contraste, não trocar legendas por perspectiva" e "Isométrico funcional | … Sem ângulos decorativos que distorçam proporções ou rotas" (tres-d-e-materialidade.md). Cores dos volumes: carne no acento, carvão em tinta, gelo na superfície; bebidas no azul de --informacao, adaptação declarada para o líquido ser reconhecido (o Padrão 3d não define cor de material para água). Interação-assinatura: o diagrama volumétrico responde ao seletor (início) e ao plano calculado (resultado); os volumes sobem em 360 ms quando o diagrama aparece e respondem em 200 ms aos botões de mais e menos, com desaceleração; valor digitado redesenha sem animar; tudo desligado em prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
