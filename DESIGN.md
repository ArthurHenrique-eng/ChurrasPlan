---
name: ChurrasPlan
description: Planejamento de churrasco com a conta à mostra, no design system Padrão 3d.
colors:
  fundo-principal: "#f8f5f0"
  superficie: "#fffdf9"
  superficie-elevada: "#ffffff"
  superficie-recuada: "color-mix(in oklab, #d8d0c7 32%, #f8f5f0)"
  texto-principal: "#24211e"
  texto-secundario: "#665f58"
  borda: "#d8d0c7"
  borda-controle: "#8f857b"
  marca-acento: "#a64b32"
  marca-acento-forte: "#8a3d28"
  texto-sobre-acento: "#ffffff"
  sucesso: "#28705a"
  atencao: "#96651d"
  erro: "#b33a3a"
  informacao: "#376b86"
  fundo-principal-escuro: "#171614"
  superficie-escuro: "#211f1c"
  superficie-elevada-escuro: "#2b2824"
  superficie-recuada-escuro: "#1d1b19"
  texto-principal-escuro: "#f5f0e8"
  texto-secundario-escuro: "#c7bfb5"
  borda-escuro: "#4a443e"
  borda-controle-escuro: "#7d746b"
  marca-acento-escuro: "#d97858"
  marca-acento-forte-escuro: "#e8957a"
  texto-sobre-acento-escuro: "#171614"
  sucesso-escuro: "#70c09d"
  atencao-escuro: "#e7b866"
  erro-escuro: "#f08383"
  informacao-escuro: "#83b9d5"
  brasa-brilho: "#f2a25c"
  brasa-brilho-escuro: "#ffb070"
typography:
  display:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "2.625rem"
    fontWeight: 700
    fontVariation: "'wdth' 112.5"
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    fontVariation: "'wdth' 112.5"
    lineHeight: 1.12
    letterSpacing: "-0.01em"
  headline-section:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    fontVariation: "'wdth' 112.5"
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    fontVariation: "'wdth' 112.5"
    lineHeight: 1.25
    letterSpacing: "-0.005em"
  title-small:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    fontVariation: "'wdth' 112.5"
    lineHeight: 1.25
  body:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  body-lead:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
  caption:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.2
  button:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.2
  number:
    fontFamily: "Archivo, Archivo Fallback, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif"
    fontSize: "clamp(1.75rem, 1.3rem + 1.6vw, 2.5rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
rounded:
  pequeno: "4px"
  controle: "6px"
  card: "10px"
  container: "16px"
  pill: "999px"
spacing:
  space-4: "4px"
  space-8: "8px"
  space-12: "12px"
  space-16: "16px"
  space-24: "24px"
  space-32: "32px"
  space-40: "40px"
  space-48: "48px"
  space-64: "64px"
  space-80: "80px"
  space-96: "96px"
  space-128: "128px"
components:
  button-primary:
    backgroundColor: "{colors.marca-acento}"
    textColor: "{colors.texto-sobre-acento}"
    typography: "{typography.button}"
    rounded: "{rounded.controle}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.marca-acento-forte}"
    textColor: "{colors.texto-sobre-acento}"
  button-secondary:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    typography: "{typography.button}"
    rounded: "{rounded.controle}"
    padding: "0 18px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.superficie-recuada}"
    textColor: "{colors.texto-principal}"
  button-ghost:
    textColor: "{colors.marca-acento}"
    typography: "{typography.button}"
    rounded: "{rounded.controle}"
    padding: "0 18px"
    height: "44px"
  button-dark:
    backgroundColor: "{colors.texto-principal}"
    textColor: "{colors.fundo-principal}"
    typography: "{typography.button}"
    rounded: "{rounded.controle}"
    padding: "0 18px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.erro}"
    textColor: "{colors.texto-sobre-acento}"
    typography: "{typography.button}"
    rounded: "{rounded.controle}"
    padding: "0 18px"
    height: "44px"
  button-lg:
    padding: "0 24px"
    height: "52px"
  input:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    typography: "{typography.body}"
    rounded: "{rounded.controle}"
    padding: "10px 12px"
    height: "44px"
  contador:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.controle}"
    height: "46px"
    width: "220px"
  card:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.card}"
    padding: "clamp(16px, 2.4vw, 32px)"
  nota-resumo:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.card}"
    padding: "24px"
  folha-de-contas:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.container}"
  badge:
    textColor: "{colors.texto-secundario}"
    typography: "{typography.caption}"
    rounded: "{rounded.pequeno}"
    padding: "3px 8px"
    height: "24px"
  alert:
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.card}"
    padding: "12px 16px 12px 44px"
  dialog:
    backgroundColor: "{colors.superficie-elevada}"
    textColor: "{colors.texto-principal}"
    rounded: "{rounded.container}"
    padding: "32px 24px 24px"
    width: "520px"
  dialog-obrigatorio:
    width: "440px"
  site-header:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.texto-secundario}"
    height: "72px"
  app-bar:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.texto-secundario}"
    height: "64px"
---

# Design System: ChurrasPlan

## Overview

**Creative North Star: "A Conta à Mostra"**

O ChurrasPlan veste o Padrão 3d: sóbrio, editorial, humano e preciso. A base é um neutro quente de papel (fundo principal, superfície e superfície elevada em três degraus quase brancos), a tinta é um marrom-grafite quente e há um único acento terracota, reservado para o que se faz (ação, link, seleção, foco). Uma só família, a Archivo, faz tudo: os títulos vêm em 700 e um pouco mais largos (largura 112,5%), e a interface e os números ficam na largura normal, com algarismos tabulares, porque a quantidade e o preço são o conteúdo.

A assinatura é o volume isométrico: cada quantidade do churrasco (carne, bebidas, carvão, gelo) vira um bloco de altura proporcional ao número, rotulado com kg ou litros, sobre uma linha de base. Ele mostra a conta em vez de enfeitá-la, responde ao que a pessoa digita e aparece onde o tamanho da compra é a mensagem: em miniatura, um por linha da folha de contas na primeira dobra da página inicial, e grande no resumo do resultado.

A densidade é de ferramenta de trabalho: cartões com contorno de 1 px e sem sombra nas telas do app, notas de resumo levemente erguidas por sombra, seções separadas por divisórias de 1 px e faixas de superfície, controles de 44 px. O tema segue o aparelho ou a escolha da pessoa no botão Aparência (automático, claro ou escuro); o escuro troca a profundidade por superfície mais clara e contorno.

Na página inicial, um palco 3D atrás do texto conta o churrasco em cinco capítulos, da churrasqueira acesa à loja do bairro, com objetos reais escaneados ou modelados (churrasqueira, carvão, carnes, linguiça, pão, caixa térmica, latas, pratos, saco de carvão, carrinho) e os números da folha: carnes na grelha pela carne, pratos pela turma, latas e gelo pelas bebidas. O texto e a cena conversam: apontar uma linha, um cartão ou um link destaca os objetos de que ele fala, e apontar um objeto destaca o texto dele. A cena é luz e matéria, não informação: toda quantidade continua escrita na folha, e sem 3D (efeitos desligados, movimento reduzido, aparelho sem WebGL 2 acelerado) a página é a mesma, sem as janelas do palco.

**Key Characteristics:**
- Neutro quente com um só acento terracota, usado em ação, link, seleção e foco.
- Archivo em tudo: títulos em 700 e largura 112,5%; interface e números tabulares na largura normal.
- Raios em quatro degraus: 4 (selos), 6 (controles), 10 (cartões), 16 (contêineres).
- Divisórias de 1 px em vez de caixas; sombra só onde algo fica sobre a mesa.
- Volume isométrico de 30° como assinatura, sempre rotulado com número e unidade.
- Hover só em ponteiro fino; movimento com ease-out e desligado em movimento reduzido ou com os efeitos desligados.
- Palco 3D na página inicial, atrás do texto, com objetos reais e os números da folha, ligado ao texto nos dois sentidos; a página funciona igual sem ele.

## Colors

Paleta de papel e tinta quentes com um acento terracota controlado e quatro cores de estado sóbrias; cada cor tem par no tema escuro (sufixo `-escuro`), que entra pela escolha no botão Aparência ou, no automático, por `prefers-color-scheme`.

### Primary
- **Terracota de Brasa** (marca-acento): botão primário, links, caixa marcada, rádio, trilho do controle deslizante, etapa atual, indicador da aba atual na barra do app, anel de foco e cursor de texto. No tema escuro vira um terracota claro, e o texto sobre ele passa a ser a tinta escura.
- **Terracota Assado** (marca-acento-forte): hover do primário e de links; no escuro é o degrau mais claro, usado também quando o acento puro ficaria abaixo de 4,5:1 sobre o véu.

### Neutral
- **Papel de Toalha** (fundo-principal): fundo de todas as páginas e cor da barra de rolagem.
- **Papel Quente** (superficie): cabeçalho do site, barra do app, faixas de seção na home, campos somente leitura.
- **Branco de Prato** (superficie-elevada): cartões, notas de resumo, campos, botões secundários, diálogos.
- **Papel Recuado** (superficie-recuada): hover de botões secundários, campos desabilitados, fundo de código; derivada por mistura de borda e fundo.
- **Tinta de Carvão** (texto-principal): texto, títulos e o botão inverso.
- **Fumaça** (texto-secundario): texto de apoio, rótulos de selo, links de navegação em repouso, ícones de seção.
- **Linha de Giz** (borda): divisórias de 1 px, contorno de cartão, trilho das etapas.
- **Contorno de Controle** (borda-controle): borda de campos, contadores, caixas de seleção e botão secundário.

### Estados
- **Verde Sálvia** (sucesso), **Mostarda** (atencao), **Vermelho Tijolo** (erro), **Azul Ardósia** (informacao): selos, alertas e erro de campo. Cada um tem um véu (mistura de 8 a 14% sobre a superfície elevada) para o fundo do alerta. O azul de informação também pinta o bloco de bebidas no volume.

### Luz
- **Brilho de Brasa** (brasa-brilho): só luz. Marca o lugar do palco 3D enquanto a cena carrega e é a luz quente que segue o mouse nos cartões da home (mistura de 16 a 22% sobre transparente). Nunca em texto, controle, borda ou fundo de seção.

### Named Rules
**A Regra do Acento Escasso.** O terracota marca o que se clica, o que está selecionado e onde está o foco. Título, ícone de seção e superfície nunca ficam no acento; o único material pintado de acento é a carne no volume.

**A Regra do Estado Escrito.** Selo e alerta sempre dizem o estado em palavras; a cor do estado só reforça o texto, nunca o substitui.

## Typography

**Display Font:** Archivo variável, peso 700, largura 112,5% (eixos limitados a peso 400 a 800 e largura 100 a 125%)
**Body Font:** Archivo variável, peso 400 a 600, largura 100% (com Archivo Fallback: três faces de métricas ajustadas sobre Arial e Arial Bold, por peso e largura, depois system-ui)
**Label/Mono Font:** Archivo; códigos de recuperação e textos técnicos usam a mesma família com algarismos tabulares

**Character:** Uma grotesca firme e um pouco larga, de etiqueta de açougue e caderno de contas. A voz dos títulos e a precisão dos números saem da mesma família; o que separa um do outro é o peso e a largura, não a troca de fonte.

### Hierarchy
- **Display** (Archivo 700 largura 112,5%, 2.625rem no celular, encolhendo com a tela abaixo de 420 px, e 4rem a partir de 768 px; no desktop com o palco ao lado, de 2.625 a 4rem conforme a largura; entrelinha 1.08/1.05, -0.02em): só o título do herói da home, limitado a 15ch e sempre em duas linhas.
- **Headline** (Archivo 700 largura 112,5%, 2.5rem; 3.5rem a partir de 768 px; -0.01em): h1 de páginas públicas.
- **Headline de seção** (Archivo 700 largura 112,5%, 2rem; 2.5rem a partir de 768 px): título de página dentro do app (até 22ch) e títulos de seção da home.
- **Title** (Archivo 700 largura 112,5%, 1.5rem; 1.75rem a partir de 768 px): h2 padrão, cabeçalho da nota de resumo, título de diálogo. Título de cartão usa 1.375rem.
- **Title small** (Archivo 700 largura 112,5%, 1.25rem): h3, itens de benefício. O h4 fica em Archivo 600 0.9375rem na largura normal.
- **Body** (Archivo 400, 1rem, entrelinha 1.55): texto corrente; frases de apoio limitadas a 62ch. O texto de abertura (body-lead) sobe para 1.125rem a partir de 768 px.
- **Label** (Archivo 500, 0.8125rem; 0.875rem a partir de 768 px, entrelinha 1.4): rótulos de campo e de contador, sempre acima do controle, em caixa de frase.
- **Caption** (Archivo 500, 0.75rem): selos, rótulos de nota, título do índice de seções.
- **Number** (Archivo 600 tabular, 1.75rem a 2.5rem, entrelinha 1, -0.02em): total e custo por pessoa. Tabelas, valores, contadores e campos numéricos usam algarismos tabulares.

### Named Rules
**A Regra da Família Única.** Título, texto, rótulo, botão e número usam a Archivo. Hierarquia é peso, tamanho e largura; nenhuma tela traz outra família. Toda quantidade e todo preço levam algarismos tabulares, para alinharem em coluna e responderem sem pular.

**A Regra da Caixa de Frase.** Rótulos, botões e selos ficam em caixa de frase e peso 500, sem maiúsculas espaçadas.

## Layout

Contêiner de 1200 px com margem lateral fluida (20 px no celular, 32 px a partir de 768, 48 a partir de 1200, 64 a partir de 1440). As áreas do app usam 1120 px e, a partir de 1080 px, um índice de seções fixo de 208 px à esquerda. Texto longo fica em 720 px.

O ritmo vem da escala de espaço em múltiplos de 4 e 8 (4 a 128 px). Seções da home respiram 64 px no celular e 96 px no desktop, separadas por divisória de 1 px ou por uma faixa de superfície de ponta a ponta. A primeira dobra da home é a folha de contas: o título e uma frase (lado a lado em 7/5 a partir de 1000 px) sobre uma folha elevada na largura do conteúdo, com cabeçalho (título e contadores de adultos e crianças), quatro linhas (volume em miniatura, nome, regra escrita com os números da turma e total) e pé com a nota das regras e a ação. A 1440 × 900 a folha cabe inteira na primeira tela e a seção seguinte começa no ritmo de 96 px, sem espremer o respiro para aparecer na dobra. No celular a regra curta vai para baixo de cada total, a nota fica em duas linhas e o botão fecha a folha na primeira tela (390 × 844); com um planejamento em andamento, o atalho para continuar ocupa o lugar da nota. Com o palco 3D, a partir de 1000 px a primeira dobra vira duas colunas iguais (título, frase e folha à esquerda; a churrasqueira à direita, da altura do título ao pé da folha), a folha usa o arranjo de tablet com linhas mais justas e a nota curta, e continua inteira na primeira tela a 1440 × 900; no celular, uma janela de 200 a 260 px com a churrasqueira fica entre a frase e a folha, e o botão passa para baixo da primeira tela. Na primeira visita, o aviso de métricas entra no fluxo logo abaixo da folha, nunca por cima dela. Cartões no app empilham com 24 px de intervalo.

No computador (a partir de 1024 px, com mouse) o site é desenhado a 90%, como o zoom de 90% do navegador: `js/core/tema.js` marca `data-escala="90"` quando o navegador segue o `zoom` padronizado do CSS, e `ds.css` aplica `zoom: 0.9` aos filhos diretos do body, menos o palco 3D e o cartão das peças, que medem a janela inteira. O zoom do navegador da pessoa continua valendo por cima. Celular e tablet ficam a 100%, com campos de 16 px e alvos de toque inteiros.

Telas são conferidas em 320, 390 e 1440 px sem rolagem horizontal; abaixo de 380 px os rótulos de botão quebram linha em vez de alargar a página. Conteúdo montado por script reserva a altura antes (etapas, palco do volume, janelas do palco 3D) para não empurrar o que já está na tela.

## Elevation & Depth

Híbrido e contido. Superfícies de trabalho (cartões do app, seções de conta) são planas com contorno de 1 px. A sombra fica para o que repousa sobre a mesa: a nota de resumo, a prévia de cardápio e a lista de exemplo usam a sombra média; diálogos usam a forte; o cabeçalho ganha a leve só depois de rolar. No tema escuro as sombras escurecem e as notas ganham contorno de 1 px na cor da borda, porque a profundidade vem da superfície mais clara.

### Shadow Vocabulary
- **Leve** (`box-shadow: 0 1px 2px rgba(36,33,30,0.06), 0 2px 8px rgba(36,33,30,0.04)`): cabeçalho do site rolado.
- **Média** (`box-shadow: 0 4px 12px rgba(36,33,30,0.08), 0 12px 28px rgba(36,33,30,0.06)`): nota de resumo, folha de contas e prévias da home.
- **Forte** (`box-shadow: 0 8px 24px rgba(36,33,30,0.12), 0 24px 48px rgba(36,33,30,0.08)`): diálogos, sobre um véu de rgba(23,22,20,0.48); o card obrigatório usa um véu de 0.64.

### Named Rules
**A Regra do Painel Plano.** Cartão de trabalho não tem sombra: superfície elevada, contorno de 1 px e raio de 10. Sombra é para a nota que se leva ao mercado e para o que flutua.

**A Regra do Contorno no Escuro.** No tema escuro, a profundidade é superfície mais clara mais contorno de 1 px; a sombra nunca é o único sinal de que algo está acima.

## Shapes

Cantos discretos e hierárquicos: 4 px em selos, fichas, caixas de seleção e números das etapas; 6 px em botões, campos, contadores e itens de navegação; 10 px em cartões, notas e alertas; 16 px na folha de contas da home e na borda superior do diálogo em folha no celular. A pílula (999 px) aparece só no interruptor e o círculo só no rádio e no indicador do interruptor. Divisórias são sempre de 1 px; trilhos de progresso têm 4 px com pontas de 2 px. Ícones são de traço, desenhados em SVG, sem ladrilho de fundo.

## Components

### Buttons
Firmes e quietos: uma ação principal por tela, as outras recuam.
- **Shape:** cantos de controle (6 px), altura mínima de 44 px (52 px no grande, 36 px no pequeno), contorno de 1 px.
- **Primary:** terracota com texto sobre acento, Archivo 500 0.9375rem, 18 px de lado.
- **Hover / Focus:** hover só com ponteiro fino, troca de fundo e borda em 140 ms; pressão encolhe para 0.98 em 100 ms; foco com anel de 2 px no acento, afastado 2 px. Carregando, o rótulo some e um giro de 18 px ocupa o centro.
- **Secondary:** superfície elevada com contorno de controle; hover para a superfície recuada.
- **Ghost:** texto no acento sem fundo; hover com véu do acento. **Dark:** tinta sobre o fundo para uma segunda ação forte fora do acento. **Danger:** cor de erro.
- **Text button:** link sublinhado no acento com sublinhado a 35%, alvo de 44 px.

### Chips
- **Style:** selos de 24 px com contorno na cor do estado e texto da mesma cor, fundo transparente, caption 0.75rem.
- **State:** neutro em fumaça, sucesso, atenção e erro (o selo "Pago" da lista de compras usa sucesso); fichas de restrição usam contorno de controle e texto principal.

### Cards / Containers
- **Corner Style:** 10 px (cartão), 16 px (folha de contas da home).
- **Background:** superfície elevada.
- **Shadow Strategy:** cartões planos; nota de resumo e folha de contas com sombra média (ver Elevation & Depth).
- **Folha de contas (home):** linhas separadas por divisória de 1 px; nome do item em Archivo 700 largura 112,5%, regra em Archivo 13 a 15 px com os números da turma em tinta 600 tabular, total em Archivo 600 tabular alinhado à direita (20 px no celular, 30 px no desktop).
- **Border:** 1 px na cor da borda.
- **Internal Padding:** fluido de 16 a 32 px no cartão, 24 px na nota; cabeçalho de cartão com ícone de traço de 22 px, título 1.375rem e selo à direita.

### Inputs / Fields
- **Style:** superfície elevada, contorno de controle de 1 px, raio 6, 44 px, texto 1rem; rótulo persistente acima.
- **Focus:** borda e anel de 2 px no acento.
- **Error / Disabled:** borda de erro (após interação ou aria-invalid); desabilitado na superfície recuada com texto secundário; somente leitura com borda tracejada.
- **Contador:** um controle de − número + com botões de 44 px, divisórias internas e número Archivo 600 1.25rem tabular, até 220 px; o botão fica desabilitado no limite.

### Navigation
- **Site:** cabeçalho fixo de 72 px na superfície com divisória de 1 px; links em fumaça Archivo 500 0.9375rem, hover para tinta, página atual em tinta 600; ação "Planejar churrasco" primária à direita; no celular, botão de menu de 44 px.
- **App:** barra de 64 px; a aba atual ganha um indicador de 2 px no acento no pé do item.
- **Rodapé do site:** superfície com divisória de 1 px; marca, descrição e, abaixo dela, dois botões secundários pequenos com a marca do GitHub em `currentColor` ("GitHub do Arthur" e "Projeto no GitHub", na mesma aba), que sobem para 44 px no toque; à direita, três colunas de links.
- **Etapas:** trilho de 4 px por etapa; feitas em fumaça, atual no acento com rótulo em tinta 600.

### Alertas
Véu e contorno da cor do estado, ícone de traço de 18 px à esquerda na cor do estado, texto principal 0.9375rem, raio 10; entram com deslocamento de 4 px em 320 ms.

### Diálogos
Superfície elevada com contorno de 1 px, raio 16 e sombra forte sobre o véu; até 520 px de largura, com 32 px de respiro em cima e 24 px nos lados e embaixo; título em Archivo 700 1.5rem, largura 112,5%. Entram em 240 ms com subida de 8 px e escala de 0.98. No celular (até 480 px) viram painel inferior, e as ações se empilham com a principal por cima. Fechar é um X de traço num alvo de 44 px no canto.
- **Card obrigatório:** para quando a página não pode seguir sem uma resposta, como o código da verificação em duas etapas. 440 px, no centro da tela também no celular, véu mais denso e sem o X: Esc e clique fora não fecham, e a outra saída é sempre uma ação escrita ("Sair da conta"). Ícone de traço de 22 px ao lado do título, um texto que diz o que fica bloqueado até a resposta e o erro no próprio card, logo abaixo do campo.

### Volume isométrico
A assinatura. Um SVG em isometria de 30° com um bloco por material, altura proporcional ao valor (escala fixa até 20 kg/L, encolhe acima). Carne no acento, bebidas no azul de informação, carvão em tinta misturada, gelo num véu azul sobre a superfície. Luz pela esquerda: face esquerda na cor, topo 26% mais claro, face direita 22% mais escura, traço de 1 px na superfície e sombra suave no chão sobre uma linha de base de 1 px. Nome em Archivo 500 13 a 14 px em fumaça e valor em Archivo 600 16 a 18 px tabular. O palco reserva a altura (200 a 360 px) antes de desenhar; sem script, uma lista de números ocupa o lugar e continua disponível para leitores de tela. Entra em 360 ms com ease-out forte, responde a mudanças em 200 ms, atualiza na hora quando a mudança é digitada e não anima com movimento reduzido. Uma legenda de 0.8125rem diz que é estimativa e de quê. Na home ele aparece em miniatura (alvos de 32 × 52 px no celular, 40 × 52 px no tablet e 56 × 60 px no desktop, sem rótulos, porque o nome e o total estão na linha), um por linha da folha e todos na mesma escala: fixa até 20 kg/L, encolhe acima e, em turmas pequenas, cresce até o menor bloco ter 3 px, sem passar da altura do alvo; em qualquer turma a altura segue proporcional ao valor.

### Aparência
Botão de 40 a 44 px com ícone de traço (meio círculo no automático, sol no claro, lua no escuro), no fim do cabeçalho do site, no início da barra do app e ao lado de "Voltar ao site" nas páginas de conta. Abre um menu (popover) com o tema em três rádios (Automático, "Segue o aparelho"; Claro; Escuro) e uma caixa "Efeitos 3D e animações", que fica desabilitada e explica quando o aparelho pede movimento reduzido. A troca de tema revela o novo tema em círculo a partir do botão (560 ms) quando os efeitos estão ligados; Esc fecha e devolve o foco ao botão.

### Movimento
Três intensidades pela página. **Intensa** (home, guias, páginas comerciais e convite): blocos que começam fora da tela entram ao rolar com opacidade e 28 px em 720 ms, escalonados de 80 ms entre irmãos; o foco do teclado revela na hora. O título da home entra palavra por palavra, subindo 0,32 em e saindo de um desfoque de 10 px em 1 s, sem esconder o texto. Cartões da home recebem a luz quente que segue o mouse e inclinam até 4° em perspectiva de 900 px; botões primários grandes são atraídos até 6 px na horizontal e 4 px na vertical, com mola de 260 ms. O total de exemplo conta até o valor escrito. **Contextual** (planejador e resultado): só a entrada de 12 px em 420 ms. **Discreta** (conta, painéis, login, pagamento): só as transições de interface. Entre páginas, uma View Transition de documento mantém o cabeçalho parado. Tudo some com movimento reduzido ou efeitos desligados, e o conteúdo nunca depende do movimento para aparecer.

### Palco 3D
Um canvas fixo atrás da página, sem receber cliques, por onde a cena aparece nas janelas reservadas de cada seção da home (200 a 260 px no celular, 280 a 400 px a partir de 768 px e a coluna inteira da primeira dobra no desktop). Os objetos são reais: escaneamentos e modelos publicados sob CC BY 4.0, com autor e link em `creditos-3d.html` (link no rodapé da home), com a textura de cada um. A tábua de ripas do capítulo do cardápio, os pratos dos convidados (louça branca com filete terracota na aba) e os cubos de gelo são modelos próprios feitos no Blender (`scripts/3d/blender/modelar.py`); só a loja e os pinos do mapa são desenhados em código. A cor da marca entra no brilho do destaque, no toldo da loja e nos pinos, nunca na pintura dos objetos reais. No claro, luz de tarde e sombra macia sobre o papel; no escuro, a brasa vira a luz principal, com contraluz frio. Os objetos entram e saem de cada capítulo com atraso escalonado; o que chega depois que a pessoa já está no capítulo cresce do nada em vez de aparecer de repente. A churrasqueira gira com arrasto horizontal e balança de leve no toque, e a câmera acompanha o mouse em poucos graus. Enquanto a cena carrega, um brilho de brasa marca o lugar e some em 900 ms quando ela aparece.

**Cartão das peças.** Passar o mouse sobre carne, bebidas, carvão ou gelo da primeira dobra (ou tocar, no celular) abre um cartão pequeno sobre a peça com o que está na linha da folha: miniatura do volume, nome, total e a regra com os números da turma, copiados da folha e atualizados quando ela muda. Superfície elevada, contorno de 1 px, raio do card, sombra média e uma seta de 10 px apontando a peça; vai para baixo da peça quando não cabe sob o cabeçalho e nunca sai da tela. Entra com opacidade e escala de 0,96 a partir da seta, não recebe clique e é só visual (`aria-hidden`): a mesma informação está na folha, escrita. No toque some depois de 3,2 s.

**Texto e cena ligados.** Linhas da folha, cartões, passos, itens da lista e links da home levam `data-palco-alvo` (carne, linguica, pao, picanha, bebidas, gelo, carvao, fogo, pratos, carrinho, loja ou tudo). Ponteiro, toque ou foco de teclado visível num deles destaca os objetos do mesmo nome no capítulo: sobem de leve, a câmera se aproxima um pouco e o material ganha um brilho quente na cor do acento (24% de emissão); a brasa aviva quando o alvo é o fogo. Recipientes (churrasqueira, caixa térmica, brasas) não se movem, só brilham. No outro sentido, apontar ou tocar um objeto marca o texto dele com `palco-ligado`: linhas e passos ganham o fundo `--luz-hover`, e o cartão de público ganha um contorno de 1 px no acento por dentro. Sem barra lateral colorida.

### Marca d'água
Textura de fundo de todas as páginas: carnes (bife, picanha, linguiça, coxa, costela, espeto), utensílios (faca, garfo trinchante, pegador, grelha, tábua), carvão, chama, o ícone e o nome ChurrasPlan em Archivo 700, em traço de 3 px num ladrilho de 720 px espalhado à mão (`scripts/marca-dagua/gerar.py` gera `assets/marca-dagua.svg`). O SVG é só máscara: a cor é a tinta do tema a 5%, então acompanha claro e escuro. Camada fixa atrás do palco 3D e de toda superfície (cartões, rodapé e campos a cobrem), ladrilho de 480 a 720 px conforme a largura, primeira fileira logo abaixo do cabeçalho. Some na impressão e em cores forçadas. Com ela, o texto secundário fica acima de 4,5:1 mesmo sobre um traço (5,3:1 no claro, 8,9:1 no escuro).

## Do's and Don'ts

### Do:
- **Do** use o terracota só em ação, link, seleção, foco e no bloco de carne do volume.
- **Do** escreva quantidades e preços em Archivo com algarismos tabulares e unidade (kg, L, R$).
- **Do** mantenha controles com 44 px de altura mínima e raio 6; cartões com raio 10 e contorno de 1 px.
- **Do** coloque todo hover dentro de `(hover: hover) and (pointer: fine)` e dê ao toque uma resposta de pressão de 100 ms.
- **Do** separe seções com divisórias de 1 px ou faixas de superfície antes de recorrer a caixas.
- **Do** rotule cada bloco do volume com nome e valor e acompanhe o diagrama com a legenda de estimativa.
- **Do** dê a cada cor de estado um texto que diga o estado.
- **Do** reserve o espaço do palco 3D antes da primeira pintura e deixe a página idêntica ao layout sem 3D quando ele não vier.
- **Do** leve para a cena 3D só números que a página já mostra escritos.

### Don't:
- **Don't** pinte títulos, ícones de seção ou fundos de seção no acento.
- **Don't** ponha sombra em cartões de trabalho do app; sombra é da nota de resumo, das prévias e dos diálogos.
- **Don't** traga uma segunda família de fonte; hierarquia é peso, tamanho e largura da Archivo.
- **Don't** troque um objeto real do palco por geometria desenhada; um modelo novo entra pelo `scripts/3d/modelos-reais.json`: de terceiros, com licença e crédito; feito para o site, pela seção `blender`, gerado por `scripts/3d/blender/modelar.py`.
- **Don't** suba a marca d'água acima de 5% nem pinte o ladrilho: ela é textura, não ilustração; peça nova entra pelo gerador.
- **Don't** use rótulos em maiúsculas espaçadas nem rótulo pequeno acima do título.
- **Don't** troque o rótulo do volume por perspectiva nem incline o diagrama fora da isometria de 30°.
- **Don't** anime o volume enquanto a pessoa digita nem quando o sistema pede movimento reduzido.
- **Don't** ponha conteúdo, rótulo ou ação só dentro do 3D, nem 3D e movimento intenso em painéis de trabalho, conta, login e pagamento.
- **Don't** use o brilho de brasa em texto, controle ou fundo; ele é luz.
