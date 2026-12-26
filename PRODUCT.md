# Product

Registro da verdade do produto para o trabalho de design. Fatos marcados com a seção de origem vêm de `docs/ChurrasPlanSaaS.md`; os marcados como *(inferido)* foram deduzidos do código e ainda não foram confirmados pelo Arthur.

## Platform

web

## Stack

Frontend estático em HTML, CSS e JavaScript sem framework nem etapa de build (`FrontEnd/`), publicado na Vercel com `"framework": null`. API FastAPI no Render e banco PostgreSQL no Neon. CSP sem script inline; MapLibre pelo jsDelivr. PWA com service worker (`FrontEnd/sw.js`). (§2, §20.3)

## Users

- **Organizador de churrasco (B2C):** quem monta o churrasco de família, aniversário, firma ou turma e precisa saber quanto comprar e quanto custa por pessoa. Usa principalmente no celular, em casa ou no mercado. (§1; uso no celular *(inferido)*)
- **Convidado:** responde ao convite (RSVP) sem criar conta. (§5)
- **Parceiro (B2B):** supermercado ou açougue que cadastra estabelecimento, produtos, preços e ofertas e acompanha métricas agregadas. (§1, §5)
- **Profissional:** churrasqueiro ou buffet que usa a área profissional. *(inferido da página `profissional.html`)*
- **Administrador:** gestão de contas, moderação de parceiros e auditoria. (§5)

## Product Purpose

Planejar um churrasco de ponta a ponta: participantes, carnes, bebidas, acompanhamentos e insumos, restrições alimentares, orçamento, lista de compras, custo por pessoa, divisão de despesas, convites e onde comprar. O backend é a fonte de verdade dos cálculos; o frontend coleta entradas e apresenta resultados. (§1)

## Positioning

Estimativas transparentes e explicáveis em vez de chute: a quantidade vem das pessoas, da duração e do perfil de consumo, e preço de referência é diferente de oferta real. (§1, §3.2)

## Operating Context

Planejamento feito dias antes do evento e consultado de novo na hora da compra, muitas vezes no celular e em pé no mercado *(inferido)*. A API no plano gratuito do Render dorme depois de 15 minutos sem uso e leva cerca de um minuto para voltar, então telas precisam de estados de espera claros. (§20.3)

## Capabilities and Constraints

- Até 500 pessoas por churrasco; duração de 1 a 48 horas. (§3.1)
- Bebida alcoólica só com adultos que bebem. (§3.1)
- Gratuito e de código aberto (MIT): todas as funções liberadas, sem planos, assinatura ou pagamento, inclusive nas próximas versões. (§29)
- Preservar ids, `name`, atributos `data-*`, textos usados pelos testes E2E, rotas e ordem dos scripts. (§20.3)
- Conteúdo montado por script não pode empurrar o que já está na tela. (§20.4)

## Brand Commitments

- Nome e logotipo ChurrasPlan (ícone com carne, chama e faca; palavra "Churras" em vermelho e "Plan" em grafite). Os arquivos ficam em `FrontEnd/assets/`. (§20.2)
- Visual definido pelo design system "Padrão 3d" do Arthur (pedido de 29/11/2026): sóbrio, editorial, humano e preciso, base neutra quente e acento controlado.
- Português do Brasil, frases diretas, rótulos em caixa de frase. (§20.1)

## Evidence on Hand

Cálculo real do backend, catálogo de carnes, bebidas e extras, guias de quantidade por pessoa e por número de convidados (`FrontEnd/guias/`). Não há depoimentos, números de uso nem fotos próprias no repositório *(inferido)*.

## Product Principles

1. A conta é mostrada, não escondida: toda quantidade e todo preço têm origem explicável.
2. Uma ação principal por tela.
3. Funciona no celular, com a API acordando devagar e com a conexão fraca.

## Accessibility & Inclusion

WCAG 2.2 AA: contraste mínimo 4,5:1 no texto, foco visível, alvos de 44 px, `prefers-reduced-motion` respeitado, estados nunca só por cor. Telas conferidas em 320, 390 e 1440 px sem rolagem horizontal. (§20.4)
