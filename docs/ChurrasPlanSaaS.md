# ChurrasPlan SaaS B2B2C — Memória técnica mestra

> **Documento canônico:** `docs/ChurrasPlanSaaS.md`. **Branch:** `main`, que já contém tudo o que estava em `Saas-ChurrasPlan` (conferido em 26/12/2026).
> **Projeto gratuito e de código aberto (26/12/2026):** licença MIT, sem planos, assinaturas nem meios de pagamento. A seção 29 vale mais que qualquer trecho deste documento sobre Stripe, Premium, planos, entitlements ou monetização, mantido só como histórico.
> **Atualizado:** 26/12/2026 (seção 29). **Base histórica auditada:** commit `208f34954033dc7bb280bdaa72194ba1e37d854c`. **Revisão de lançamento:** API v6.10.0, Alembic head `20261012_0024`; implementação/evidências/gates na seção 19.
> **Revisão funcional comprovada:** commit `8b3112a48bd7d271a858a1925e59c982043d6434`, [CI 38195317834](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317834), [CodeQL 38195317935](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317935) e [Container security 38195317810](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317810), todos success em 12/10/2026. Atualizações documentais posteriores não substituem essa identificação exata.
> **Revisão visual do frontend:** design system Brasa em todas as páginas, sem mudança de API, schema ou regras (seção 20, 27/11/2026).
> **Experiência imersiva:** tema Hybrid escolhido pela pessoa e palco 3D na página inicial, sem mudança de API, schema ou regras (seção 24, 17/12/2026, em PR).
> **Objetivo:** consolidar as **35 notas Markdown** pré-existentes em `docs/` num único contexto de leitura. Os originais permanecem recuperáveis por links imutáveis no Git, listados na seção de histórico, sem manter arquivos obsoletos concorrentes. O README e imagens de `docs/assets/` são preservados.

## 0. Como uma IA deve usar e manter este documento

1. **Ler este arquivo primeiro**, depois o README e os arquivos relevantes de implementação; não confundir memória documental com código executável.
2. **Hierarquia de evidências:** código, migrations e testes da branch examinada > CI e configuração efetiva > este documento > notas históricas > intenção relatada em conversa. Documentar divergências; nunca apagar fatos antigos sem registrar a correção.
3. **Estados de entrega:** IMPLEMENTADO (verificável no repositório), VALIDADO (com teste/ambiente e data explícitos), RELATADO LOCALMENTE (informado pelo desenvolvedor, mas não visto na branch), EM DESENVOLVIMENTO e PLANEJADO. Nunca marcar como pronto apenas porque a rota, tabela ou documentação existe.
4. Antes de qualquer mudança: identificar o commit/branch, investigar dependências, preservar compatibilidade, migrar schema com Alembic, atualizar testes e **atualizar esta memória** com evidência, riscos e próximos passos.
5. **Nunca registrar segredos**, senhas, chaves, tokens, dados pessoais reais ou detalhes de clientes neste arquivo. Usar nomes de variáveis e valores ilustrativos.
6. Mudanças de arquitetura ou requisito devem ser registradas em seções temáticas, não em novos arquivos Markdown de progresso sob docs/. Registrar decisões e mudanças nas seções 15 e 16; evitar repetição e contradições.
7. Não substituir conceitos precisos do domínio por simplificações que percam unidades, arredondamentos, rastreabilidade, autorização ou estados de preço.

## 1. Identidade e proposta de valor

**ChurrasPlan** é um aplicativo web full stack brasileiro para planejar churrascos de ponta a ponta: dimensionamento de participantes, carnes/bebidas/acompanhamentos/insumos, restrições alimentares, orçamento, lista de compras, custo por pessoa, divisão de despesas, histórico, convites/RSVP e escolha de estabelecimentos. O projeto é **gratuito e de código aberto** (seção 29) e atende três públicos:

- **B2C:** organizadores e convidados de churrascos; estimativas transparentes, conveniência e fluxo de planejamento.
- **B2B:** supermercados, açougues e parceiros comerciais; cadastro de estabelecimentos, produtos/SKUs, preços/ofertas e métricas agregadas.
- **Operação da plataforma:** administradores, moderação de parceiros, gestão de usuários e políticas.
- **Sem monetização:** não há planos, assinaturas nem cobrança. As tabelas antigas de cobrança são históricas.

Princípio central: o backend é a fonte de verdade de cálculos, persistência, identidade e autorização; o frontend coleta entradas, apresenta resultados e administra a interação. Preços de referência e ofertas reais têm semânticas diferentes.

## 2. Stack e organização

| Camada | Stack e responsabilidades atuais |
|---|---|
| Frontend | HTML/CSS/JavaScript modular e PWA em `FrontEnd/`; design system Brasa (`css/ds.css` + `css/pages/`, seção 20), Service Worker e MapLibre GL |
| API | FastAPI, API v6.10.0, Pydantic, SQLAlchemy; `BackEnd/Python/main.py`, `routers/`, `schemas/`, `services/` |
| Persistência | PostgreSQL (Neon 18 em produção, PostgreSQL 18 em Docker/CI) via psycopg 3; MySQL 8.4 mantido como compatibilidade; SQLite para unidade; Alembic até `20261012_0024` (seção 10.1) |
| Tenant B2B | `models/organizacao.py`, `routers/parceiros.py`, `equipe.py`, `operacao_b2b.py`, `comercial_b2b.py` |
| Limites técnicos | `services/limites_organizacao.py`, `services/equipe_organizacao.py` e `routers/assistente.py`, iguais para todas as contas (seção 29.2) |
| Infra | `docker-compose.dev.yml`, `docker-compose.production.yml`, Nginx, Caddy, CI, CodeQL e Dependabot |

**B2C:** Home → planejamento → carnes/bebidas/extras → resultado/checklist → histórico/convites/RSVP → Onde comprar → conta e ferramentas. Calculadora física e comercial é determinística no backend, não no frontend.

**B2B:** parceiro → organização/membros → seleciona tenant → filiais → genéricos/SKU → ofertas/CSV → campanhas moderadas → relatórios. Admin global é distinto de proprietário/gestor local.

**Contratos base:** `GET /api/health` e `GET /api/health/ready`; documentação OpenAPI em `/docs` quando exposta. Monólito modular, preferível a microserviços sem necessidade comprovada.

## 3. Modelo de domínio e regras matemáticas invariantes

### 3.1 Pessoas e escolhas

Entradas contemplam homens adultos, mulheres adultas, crianças, quantos adultos consomem álcool, duração, tipo de evento, perfil de consumo, seleção de carnes/bebidas/itens extras, restrições e opções vegetarianas/veganas. A soma de pessoas deve respeitar o limite do contrato de negócio (**até 500**, conforme revisão v0.2); a duração foi alinhada a **1–48 horas** na revisão frontend v2.3. Confirmar validações vigentes antes de alterar limites.

Restrições alimentares e seleções explícitas devem repercutir no cálculo. Bebida alcoólica é desabilitada quando não há consumidores adultos correspondentes; não permitir quantidade de consumidores de álcool maior que adultos do grupo.

### 3.2 Separar necessidade, compra, oferta e pagamento

Fluxo obrigatório:

~~~text
Escolhas do evento
  → quantidade_necessaria (unidade de consumo)
  → arredondamento comercial do produto (embalagem/incremento)
  → quantidade_compra (quantidade física coberta pela compra)
  → quantidade_embalagens, quando aplicável
  → oferta/preço por unidade_venda
  → subtotal_estimado (snapshot histórico do planejamento)
  → valor_pago real no checklist (quando informado)
~~~

**Invariantes:**
- quantidade_necessaria **não** é embalagem.
- quantidade_compra **não** é contagem de pacotes; é a quantidade física coberta, na unidade de consumo.
- quantidade_embalagens armazena a contagem comercial quando a venda é fechada.
- preco_unitario corresponde à unidade_venda do produto.
- subtotal_estimado é calculado sobre **compra comercial**, e não apenas necessidade teórica; valores monetários são DECIMAL/Numeric, não FLOAT.
- Nunca misturar litros de cerveja com número de latas; o exemplo do catálogo é lata de 350 ml. Carvão padrão é saco de 3 kg, água garrafa de 1,5 L e gelo saco de 5 kg.
- Para venda fracionada, aplicar o incremento específico do produto; não aplicar arbitrariamente um pacote global de 2 kg a todas as carnes.
- O usuário precisa selecionar explicitamente extras como gelo; o tipo de evento e perfil influenciam coeficientes; coeficientes personalizados, como carvão por kg de carne, devem ser realmente usados.
- GET/POST/PUT devem conservar significado e snapshot do mesmo item; alterações futuras em catálogo/oferta não reescrevem históricos.
- Churrascos possuem chave_cliente de idempotência; recarregar a página de resultado não deve gerar novo evento.
- A oferta atual de um estabelecimento é a observação mais recente elegível; histórico de observações é separado da seleção de oferta atual.

**Onde estão as regras:** services/calculo_carne.py, calculo_bebidas.py, calculo_extras.py, calculo_precos.py, utils_calculo.py, catalogo_produtos.py e schemas/routers correspondentes. Não inventar coeficientes ou fórmulas sem auditar esses arquivos.

### 3.3 Orçamento completo, parcial e divisão

- Sem qualquer preço elegível/referência: não inventar custo nem habilitar divisão fictícia.
- Precificação **parcial:** exibir subtotal conhecido, custo por pessoa e divisão identificados como parciais.
- Precificação **completa:** estimativa total, custo por pessoa e divisão sobre a base completa.
- Quando o checklist contém valores reais para todos os itens, o total efetivamente pago tem prioridade como base de divisão.
- A flag estimativa_precos_completa distingue os estados. Economia real requer conjuntos comparáveis completos.

A correção v6.3.1 eliminou o comportamento antigo de ocultar custo por pessoa/divisão se faltasse uma única oferta. Usar testes de regressão para não reintroduzir isso.

## 4. Catálogo, referências de preço e ofertas

**Produto genérico ≠ SKU comercial.** A calculadora dimensiona o genérico (ex.: cerveja); o parceiro anuncia produto comercial com produto_pai_id, marca, variante, fabricante, EAN, SKU, embalagem, unidade de venda, venda fracionada e incremento.

O catálogo permite categorias amplas para parceiros (carnes, bebidas, mercearia, laticínios, padaria, hortifruti, congelados, limpeza, higiene, descartáveis etc.). A revisão de setembro/2026 expandiu genéricos; a migration **20260925_0008** garante catálogo básico do planejador em instalações novas. O catálogo de planejamento documentado historicamente tinha **49 itens**, incluindo **23 carnes**; verificar contagens na instalação real.

**Prioridade de fonte de preço para planejar:**
1. Oferta real, atual e elegível de estabelecimento ativo/verificado.
2. Preço de referência nacional de planejamento (**BR-2026-09**, quando o slug está coberto).
3. Item sem preço, com sinalização de estimativa parcial/incompleta.

Preços de referência não são ofertas de lojas, não entram no ranking de estabelecimentos e não são garantia de preço atual. O arquivo de referência contém valores estimativos nacionais por unidade/embalagem (e aliases para frango-generico e linguica-generica). O seed demonstrativo em scripts/seed_demo.py é para desenvolvimento/E2E e **não representa preço comercial real**.

Fontes de calibração originalmente registradas: [PROCON Joinville 2026](https://www.joinville.sc.gov.br/publicacoes/pesquisas-de-precos-procon-churrasco-2026/), [PROCON Patos/PB](https://patos.pb.gov.br/noticias/proconpatos-divulga-preco-a16419.html), [Neogrid](https://neogrid.com/noticias/churrasco-e-bebidas-ficam-caros-na-copa/) e [Carrefour](https://mercado.carrefour.com.br/). Recalibrar com data/fonte e testes ao atualizar referências.

**Publicação de ofertas:** ofertas de estabelecimentos não verificados não devem aparecer como recomendações públicas válidas. Histórico de preço, atualidade, validade, embalagem e disponibilidade precisam ser respeitados; evita-se associar fontes externas de localização a preços inexistentes.

## 5. Usuários, convidados, parceiros e administração

**Papéis:** usuario (planejamentos e dados próprios), parceiro (dados próprios + operação comercial dos seus estabelecimentos), admin (gestão e moderação). Cada permissão tem de ser verificada no **backend**, não apenas pela visibilidade de botões.

**Conta:** cadastro, login/logout, verificação de e-mail, recuperação de senha, sessão por cookie, proteção CSRF, histórico, repetir churrasco, consentimentos e direitos de privacidade.

**Convites/RSVP:** o organizador compartilha convite; convidado responde sem conta. Atualização/idempotência de RSVP e segredo de edição do próprio convidado devem manter seus limites de autorização; não expor o segredo de edição ao organizador.

**Parceiro B2B:** cadastro e gestão de estabelecimentos, catálogo comercial e ofertas; painel de parceiro com métricas agregadas de visualização/clique, sem identificação de usuário/churrasco/sessão/IP/coordenadas. Essas métricas não são prova antifraude apta a cobrança por clique/impressão. Moderação pelo administrador antes de publicação externa elegível.

**Admin:** painel, gestão de contas/papéis/status, moderação de estabelecimentos, auditoria e manutenção de eventos técnicos. Senha em hash, nunca recuperável em claro. O helper Windows scripts/set_admin.ps1 solicita senha de modo seguro, ativa/verifica admin e revoga sessões ao redefinir a senha; scripts/create_admin.py é alternativa por linha de comando com cuidados contra vazamento.

## 6. Onde comprar, otimização e Geoapify

O subsistema combina **estabelecimentos e preços próprios/verificados** com **descoberta geográfica externa opcional**:

- Geoapify Places API: estabelecimentos próximos; Geoapify Address Autocomplete: busca por endereço; Map Tiles Geoapify com dados OpenStreetMap.
- Mapa visual atual utiliza **MapLibre GL** (confirmado em FrontEnd/js/onde-comprar.js), com atualização de pontos no movimento/zoom.
- O backend executa chamadas externas e encaminha tiles; **GEOAPIFY_SERVER_API_KEY nunca deve ser devolvida ao navegador**. Variáveis principais: GEOAPIFY_ENABLED e GEOAPIFY_SERVER_API_KEY.
- Localização por navegador requer autorização do usuário; busca de endereço funciona como alternativa. Coordenadas devem obedecer latitude −90…90 e longitude −180…180, com graus decimais corretos (não confundir valores escalados por 10^6).
- Resultados externos devem ser rotulados como Geoapify/OpenStreetMap; não viram ofertas próprias, nem fontes de preços automaticamente.
- Comparação/otimização contemplam preço, distância, avaliação/equilíbrio e múltiplos estabelecimentos, mas só precificam usando ofertas próprias elegíveis.
- Sem Geoapify configurada, estabelecer fallback para lojas internas e otimização sem camada de mapa/descoberta externa.

**Nota histórica importante:** a v6.4 descrevia Google Maps/Places opcional. A v6.5 o substituiu por Geoapify. A release note antiga de v6.5 citava Leaflet e chave pública separada, mas o **código atual** usa MapLibre e tiles proxied pelo backend com uma chave de servidor. Não reintroduzir Google/Leaflet por leitura descontextualizada das notas antigas.

## 7. Autenticação, segurança, LGPD e limites do PWA

**Controles implementados:** senhas novas em Argon2id e migração de hashes PBKDF2 legados no login; segredos de sessão e tokens opacos persistidos somente por hash; cookie churrasplan_session HttpOnly, SameSite=Lax e Secure em produção (correção: até 01/12/2026 o código usava SameSite=None em produção, apesar deste texto; ver seção 23); cookie churrasplan_csrf para o frontend; checagem CSRF em mutações autenticadas; rate limiting com identificadores HMAC; headers de segurança/HSTS; CORS e Trusted Hosts explícitos; limite de payload; auditoria admin; validação de configuração de produção; pip-audit e bandit em CI.

**LGPD técnica:** termos/privacidade versionados, aceite de documentos, marketing opcional e separado, exportação JSON e exclusão autenticada/reconfirmada da conta. Dados pessoais envolvidos: cadastro, churrascos salvos, respostas de convidados, restrições voluntárias, dados comerciais e registros técnicos mínimos. Sem cookies de publicidade/analytics habilitados por padrão na base documentada.

**PWA:** manifest, ícones 192/512/maskable, service worker, cache controlado apenas para assets/páginas públicas, fallback offline e indicador de conectividade. **Não** cachear respostas /api nem páginas privadas como fallback. Não existe sincronização offline garantida para escritas, checkout, conta ou checklist.

**Pendências legais/operacionais para produção comercial:** definir controlador/razão social/CNPJ, canal de privacidade e encarregado quando aplicável; bases legais e prazos de retenção; subprocessadores reais e acordos; resposta a incidentes e titulares; backups/retenção; política pública revisada juridicamente. Controles técnicos não equivalem a conformidade organizacional concluída.

## 8. SaaS Stripe TEST e direitos dos planos (histórico, encerrado em 26/12/2026)

> **Removido do código em 26/12/2026.** Rotas, serviços, telas e variáveis descritos aqui não existem mais. O texto fica como registro do que foi construído; o estado atual está na seção 29.

**No código SaaS (não na main):** estão implementados Checkout, portal, webhook, reconciliação, faturas e assinaturas Stripe **Test/Sandbox** para usuário Premium e organizações Pro/Business. **Não** há cobrança Stripe Live habilitada. O backend recusa `sk_live_`; `BILLING_ENABLED` é desligado por padrão. A configuração aceita `STRIPE_SECRET_KEY=sk_test_...` ou uma chave restrita Test `rk_test_...`, `STRIPE_WEBHOOK_SECRET=whsec_...` e Price IDs do sandbox, sem versionar segredos.

### Planos mensais configurados e verificados contra Price IDs

| Público | Plano interno | Preço mensal alvo aprovado | Configuração Stripe Test |
|---|---|---:|---|
| Consumidor Premium | `premium` | R$ 9,90 | `STRIPE_PRICE_USER_PREMIUM_MONTHLY` e `STRIPE_EXPECTED_PREMIUM_MONTHLY_CENTS=990` |
| Mercado Básico | `pro` | R$ 49,90 | `STRIPE_PRICE_PRO` e `STRIPE_EXPECTED_PRO_MONTHLY_CENTS=4990` |
| Mercado Pro | `business` | R$ 99,90 | `STRIPE_PRICE_BUSINESS` e `STRIPE_EXPECTED_BUSINESS_MONTHLY_CENTS=9990` |

Preço vem do Stripe Test e é validado no servidor: modo teste, moeda BRL, Price `price_` ativo, recorrência/intervalo compatível e valor esperado; conflito entre IDs ou Price divergente resulta em HTTP 503. Anuais ficam indisponíveis até configurar IDs e `STRIPE_EXPECTED_*_YEARLY_CENTS` positivos, comercialmente aprovados. `prod_` não é Price ID.

**Entitlements pessoais:** `assinaturas_stripe_usuario` reconciliada com status `active` e período futuro é a única fonte de Premium; `usuarios.plano` e `assinaturas_usuario` legados não dão direito. Free permite até **5 eventos novos salvos**; Premium libera ilimitados, exportação PDF/CSV, modelos reutilizáveis, análise de custos e comparação avançada. Usuário Free após downgrade mantém acesso/edição aos registros anteriores, mas não cria novos acima do limite. Criar, repetir ou vincular consome quota; atualização idempotente não. `GET /api/planos/meus-beneficios` devolve direitos, limites e uso.

**Entitlements B2B:** organizações começam em Free; Pro/Business derivam de assinatura Stripe Test reconciliada e vigente ou cortesia administrativa válida e auditada. `services/entitlements.py` aplica quotas no backend, por tenant, inclusive sob concorrência. Somente `proprietario` local contrata/cancela/troca plano empresarial. Gestor/editor/leitor não acessam faturamento alheio. Ter cartão ou link de checkout não altera o tier; é o estado reconciliado que autoriza.

**B2B APIs:** `GET /api/billing/planos-publicos`, `/catalogo`, `/assinatura`, `/faturas`; `POST /api/billing/checkout`, `/sincronizar`, `/portal`, `/cancelar`, `/reativar`, `/trocar-plano`. **B2C APIs:** `GET /api/billing/usuario/catalogo`, `/assinatura`, `/faturas`; `POST /api/billing/usuario/checkout`, `/sincronizar`, `/portal`, `/cancelar`, `/reativar`, `/trocar-periodo`. Mutações privadas exigem sessão, titularidade e CSRF.

**Webhook único:** `POST /api/billing/webhook` valida assinatura HMAC SHA-256 e timestamp, deduplica ID de evento e consulta snapshot Stripe atual; evita ativação por replay, checkout incompleto, Price estranho, tenant divergente e eventos fora de ordem. `active` e período vigente concedem benefício. `past_due` suspende Premium B2C; B2B pode ter grace period limitado a `BILLING_GRACE_DAYS` (máximo 7). `canceled/unpaid/paused/incomplete` não ativam pagos. Cancelamento ao fim do período mantém benefícios enquanto vigente; renovação, troca e reativação passam pelo Stripe, não por flags frontend.

**Navegação:** Premium redireciona a `minha-conta.html?assinatura=retorno`; parceiro a `minha-conta.html?cobranca=retorno&organizacao_id=ID`. Portal retorna à conta. `PUBLIC_APP_URL` deve ser a origem correta, com fluxo de login que conserva retorno permitido.

**Status de homologação:** as notas de 09/10 documentam testes automatizados com transporte simulado e pedem comprovação externa do sandbox. O mantenedor informou posteriormente que **concluiu** um fluxo Premium real no Sandbox, com benefícios/reconciliação e retorno corrigido via `PUBLIC_APP_URL`. Registre como **CONCLUÍDO CONFORME RELATO DO MANTENEDOR, sem comprovação no código/CI desta inspeção**, e verifique para B2B/novos ambientes antes de declarar gates satisfeitos. Produção, Stripe Connect/Tax/Invoicing e obrigações fiscais/NFS-e não estão validados.

## 9. Schema e Alembic — linha completa até 0024

**Head `20261012_0024`.** Alembic é fonte de verdade e `BackEnd/Python/sql/schema.sql` referência de instalação nova; não aplicar SQL manualmente em banco versionado.

| Migration | O que evoluiu |
|---|---|
| `20260917_0001` | baseline consistente (unidades, dados e integridade) |
| `20260918_0002` | contas, orçamento, RSVP, produtos e parceiros |
| `20260918_0003` | alinhamento do schema |
| `20260918_0004` | métricas de estabelecimentos |
| `20260918_0005` | segurança, LGPD, auditoria e rate limiting |
| `20260922_0006` | timestamps de usuário |
| `20260925_0007` | catálogo genérico ampliado |
| `20260925_0008` | catálogo base do planejador |
| `20261008_0009` | organizações/membros, associação e backfill conservador |
| `20261008_0010` | concessões administrativas e quotas B2B |
| `20261008_0011` | convites, equipe e auditoria de tenant |
| `20261008_0012` | filiais e importações CSV de ofertas |
| `20261008_0013` | catálogo CSV e campanhas |
| `20261008_0014` | Stripe TEST B2B e histórico financeiro local |
| `20261008_0015` | Stripe TEST B2C |
| `20261008_0016` | periodicidade de plano B2B |
| `20261009_0017` | modelos pessoais Premium de eventos |
| `20261012_0018` | MFA, sessões verificadas, rate counters, outbox cifrada e heartbeat |
| `20261012_0019` | leads/CRM, analytics, referral, feedback e custos operacionais |
| `20261012_0020` | clientes/propostas profissionais, favoritos e lembretes |
| `20261012_0021` | cota diária do assistente sem persistir prompts |
| `20261012_0022` | titularidade da outbox e deduplicação HMAC das interações |
| `20261012_0023` | GTIN validado e EAN único por organização |
| `20261012_0024` | contexto pseudônimo e índice para funis agregados |

**Migração/rollback:** preservar FKs e dados legados, não atribuir a uma organização SKUs de dono incerto; ensaiar `upgrade head`, `alembic check`, downgrade/upgrade, banco real (PostgreSQL e MySQL) e dados de cópia em staging. Downgrade das migrações SaaS pode apagar grants, convites, auditorias, campanhas, lotes idempotentes, modelos e registros locais de Billing, **mas não cancela assinatura remota no Stripe**. Realizar backup, avaliação de impacto e conciliação externa antes de reverter. Testes SQLite não substituem FK, charset, locks e concorrência de um banco real.

## 10. Desenvolvimento, comandos e ambientes

**Pré-requisitos típicos:** Python 3.11+ (CI usa 3.12), PostgreSQL 16+ (ou MySQL 8+ por compatibilidade), Node para checagem JS, Docker/Compose para stack completa e Playwright Chromium para E2E.

**Docker local (arquivo que realmente existe na main):**
~~~bash
cp .env.docker.example .env
docker compose -f docker-compose.dev.yml up --build
# Frontend: http://localhost:8080
# Swagger proxied: http://localhost:8080/docs
~~~

A composição de desenvolvimento cria PostgreSQL 18, aguarda readiness, aplica alembic upgrade head, carrega seed demo por padrão (LOAD_DEMO_DATA=false para desabilitar), inicia FastAPI e depois Nginx. Nunca usar senhas/defaults de desenvolvimento na produção.

**Execução separada sem Docker:**
~~~bash
cd BackEnd/Python
python -m venv .venv
# ativar o ambiente virtual conforme SO
pip install -r requirements-dev.txt
# configurar .env e um banco PostgreSQL local (DATABASE_URL, seção 10.1)
alembic upgrade head
python scripts/seed_demo.py       # opcional, apenas desenvolvimento
uvicorn main:app --reload --port 8000
# Em outro terminal:
cd FrontEnd
python -m http.server 5500
~~~

Frontend local: http://127.0.0.1:5500; API local: http://127.0.0.1:8000. A API no frontend usa /api no mesmo domínio em produção por padrão, com configuração explícita para hosts diferentes. PUBLIC_APP_URL precisa refletir a URL acessada pelo cliente, principalmente para retorno de e-mail/pagamento.

**Variáveis críticas:** APP_ENV, DATABASE_URL ou DB_DRIVER/DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME, AUTO_CREATE_SCHEMA=false, PUBLIC_APP_URL, CORS_ORIGINS, COOKIE_SECURE, REQUIRE_EMAIL_VERIFICATION, SECURITY_PEPPER, TRUSTED_HOSTS, SMTP_*, GEOAPIFY_ENABLED, GEOAPIFY_SERVER_API_KEY, LOAD_DEMO_DATA. Nunca commit de .env/credenciais.

**Produção Docker:** usar **docker-compose.production.yml**, .env.production.example como modelo, domínio DNS A/AAAA, portas 80/443 e Caddy emitindo TLS; frontend Nginx e API/PostgreSQL na rede interna. Verificar compatibilidade das variáveis no compose/config antes de executar. Configuração insegura deve interromper a inicialização da API. Fazer backup, ensaio em staging, migrations e smoke test /api/health/ready. Criar primeiro admin com helper seguro e manter segredo fora do Git.

### 10.1 Banco de dados: PostgreSQL (Neon) desde 27/11/2026

**Motivo:** o MySQL gratuito do Aiven foi encerrado (host deixou de resolver em 26–27/11/2026) e a API no Render parou de subir, porque `alembic upgrade head` roda antes do uvicorn. O Render não oferece MySQL gerenciado; o PostgreSQL gratuito do Neon é permanente e tem região AWS us-east-1, próxima do Render (Virgínia). Decisão do proprietário em 27/11/2026.

**Estado:** IMPLEMENTADO na branch `claude/project-thread-8zeflo` (PR para `main`); TESTADO em PostgreSQL 16 local e no CI (PostgreSQL 18, a mesma versão do Neon: 18.7, região aws-us-east-1, fuso padrão GMT). NÃO está em produção até o merge e a troca de `DATABASE_URL` no Render.

**Conexão:**
- `DATABASE_URL` aceita a URL do provedor como vem (`postgresql://` ou `postgres://`); `config.normalizar_database_url` troca o prefixo para `postgresql+psycopg://` (psycopg 3, `psycopg[binary]`). Parâmetros como `sslmode=require` seguem para o libpq.
- No Neon, usar a URL **direta** (sem `-pooler` no host): a API já mantém pool próprio (SQLAlchemy) e as migrations precisam de sessão estável.
- Sem `DATABASE_URL`, `DB_DRIVER` (padrão `postgresql`; `mysql` para instalações antigas) monta a URL a partir de `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME`.
- Produção aceita apenas `postgresql+psycopg://` ou `mysql+pymysql://`.
- Cada conexão PostgreSQL executa `SET TIME ZONE 'UTC'` (`database.connection.configurar_sessao_postgresql`, também no Alembic): colunas `DateTime` sem fuso recebem `now()` do banco e são comparadas com `services.auth.agora()` em UTC. O teste `test_timestamps_do_banco_em_utc` falha com 3 h de diferença se isso regredir.
- `connect_timeout` de 10 s e `pool_pre_ping`: o Neon gratuito suspende o compute após 5 min sem uso e acorda na próxima conexão.

**Diferenças de dialeto tratadas no código:**
- Upserts: `insert` do dialeto `postgresql` com `on_conflict_do_update/do_nothing` em `services/limites_http.py`, `services/analytics.py` e `routers/onde_comprar.py` (MySQL continua com `ON DUPLICATE KEY`).
- Cotas: o PostgreSQL recusa `SELECT count(...) ... FOR UPDATE`. `database.connection.contagem_com_bloqueio` aplica o `FOR UPDATE` só no MySQL; nos dois bancos o lock da linha pai (organização ou usuário) serializa os escritores, e o READ COMMITTED do PostgreSQL faz cada contagem enxergar o que já foi confirmado. Usado em `services/entitlements.py`, `services/entitlements_usuario.py`, `services/equipe_organizacao.py` e `routers/profissional.py`. Atenção: `Query.with_for_update().count()` também gera `count(*) ... FOR UPDATE`; contagens com lock devem usar `select(func.count(...))` com esse helper.
- Migrations 0002, 0008 e 0009 usam `TRUE` em vez de `1` para colunas booleanas, e 0009 usa `sa.true()` como default (o PostgreSQL recusa inteiro em coluna booleana). Bancos MySQL já migrados não são afetados; os defaults `"0"`/`"1"` em texto das demais migrations são aceitos pelos dois bancos.
- Comparação de texto: o PostgreSQL diferencia maiúsculas; e-mails, códigos de filial/campanha e slugs já são normalizados antes de gravar e consultar.

**Testes de banco real:** `BackEnd/Python/tests_banco_real/` (antigo `tests_mysql/`) roda contra a URL em `DB_TEST_URL` (`MYSQL_TEST_URL` continua aceito). O CI tem os jobs **PostgreSQL real + Alembic** (com fuso do servidor propositalmente fora de UTC), **MySQL 8 real + Alembic (compatibilidade)** e **E2E Chromium + PostgreSQL**.

**Dados:** o banco novo nasce vazio. As migrations recriam tabelas e o catálogo genérico; contas, parceiros e ofertas do Aiven só voltam por cópia, e os dados dos serviços gratuitos do Aiven são apagados em 21/12/2026. A cópia usa `BackEnd/Python/scripts/copiar_mysql_para_postgres.py` (URLs em `ORIGEM_DATABASE_URL` e `DESTINO_DATABASE_URL`; sem `--executar` só confere revisões e conta linhas). O destino precisa estar no head e sem usuários; a cópia substitui o catálogo semeado pelas migrations, preserva os IDs, ajusta as sequências e roda numa única transação. Colunas que só existem na origem (como `usuarios.neon_auth_user_id`, da 0025 gravada por um preview) são ignoradas. TESTADO em MySQL 8.4 local com TLS → PostgreSQL 16: 349 linhas em 53 tabelas, comparação linha a linha sem diferença, login com a senha antiga e cadastros novos sem colisão de ID. `sql/schema.sql`, `sql/seed_data.sql` e `scripts/backup_mysql.py` continuam sendo referência/ferramenta MySQL; no PostgreSQL o Alembic é a fonte do schema e o backup deve usar `pg_dump` ou o restore do provedor (pendente).

**Passos de operação (proprietário):** criar a URL de conexão direta no Neon, colocá-la em `DATABASE_URL` no painel do Render (segredo, nunca no Git nem em chat), fazer o merge da PR (dispara o deploy) e conferir `/api/health/ready`.

## 11. CI, testes e evidências

O CI possui sete jobs GitHub Actions: **Backend unit/integration (SQLite)**, **PostgreSQL real + Alembic**, **MySQL 8 real + Alembic (compatibilidade)**, **Frontend static checks**, **Security audit**, **Docker configuration and images**, **E2E Chromium + PostgreSQL** (até 27/11/2026 eram seis, com banco real e E2E só em MySQL). CodeQL Python/JavaScript e Dependabot estão configurados. [CI do snapshot 208f349, 38004031754](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38004031754) e [CodeQL 38004031832](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38004031832): **success**. O registro da Fase 2 informa **167 testes SQLite e 12 testes MySQL** na trilha anterior; para precisão do head atual consultar logs específicos. Nenhum destes jobs certifica checkout externo real, deploy live ou backup produtivo.

**Padronização de 30/11/2026.** O workflow `ChurrasPlan CI` roda em todo PR e em push para `main` e `Saas-ChurrasPlan` (os gatilhos `master` e `develop`, inexistentes, foram removidos). Todos os jobs têm `timeout-minutes`; os três workflows (`ci.yml`, `codeql.yml`, `images.yml`) cancelam a execução anterior do mesmo PR, mas nunca a de um commit integrado. O job de backend passou a rodar `ruff` restrito a erros reais (sintaxe e nomes indefinidos: `E9,F63,F7,F82`) e `tests/test_contrato_api.py`, que valida o OpenAPI (operationId único, resposta de sucesso documentada, endpoints essenciais) e confere que toda rota `/api/...` citada no frontend existe no backend. O `pip-audit` cobre também `requirements-dev.txt`. O job **CI ok** agrega todos os jobs e é o check a exigir no ruleset da `main`, junto com `Analyze (python)`, `Analyze (javascript-typescript)`, `Container scan (backend)` e `Container scan (frontend)`.

O check externo **Workers Builds: churrasplan** vem da GitHub App *Cloudflare Workers and Pages* (Worker `churrasplan` no painel da Cloudflare). O ChurrasPlan não usa Cloudflare Workers: não há `wrangler.*` nem workflow da Cloudflare no repositório, e esse check não é requisito de qualidade. A remoção é feita fora do repositório (painel da Cloudflare e GitHub > Settings > Applications).

Pendência registrada: `ruff check --select F` acusa 226 avisos antigos (127 `F811` redefinições, 89 `F401` imports sem uso, 10 `F841`), que não bloqueiam o CI; não há verificação de tipos (mypy) nem lint de JavaScript além de `node --check`.

**Comandos:** `cd BackEnd/Python && pytest -q tests`; configurar `DB_TEST_URL` (e `DATABASE_URL` igual) para um PostgreSQL ou MySQL descartável e executar `alembic upgrade head && alembic check && pytest -q tests_banco_real`; na raiz `python scripts/validate_frontend.py`, `python scripts/validate_schema.py`, `./scripts/test_all.sh` (Windows: `.\scripts\test_all.ps1`), `pytest -q e2e` após instalar Playwright Chromium.

**Regressões SaaS:** `test_tenants_saas.py`, `test_limites_organizacao.py`, `test_equipe_organizacao_saas.py`, `test_operacao_b2b_saas.py`, `test_comercial_b2b_fase4a.py`, `test_recursos_gratuitos.py`: isolamento, limites/concorrência, autenticação, CSRF e funções liberadas (os testes de billing e entitlements saíram em 26/12/2026). **Histórico, não resultado atual:** 67 testes v0.2, 83 v3, 90 v6.3, 92 v6.3.1, 96 v6.4.

## 12. Mapa de maturidade nesta branch

| Entrega | Estado verificável |
|---|---|
| Cálculo determinístico, listas, estimativas, convites, LGPD, PWA e Geoapify | Implementado |
| Coordenadas 1A, genéricos/preços 1B, CSP/Compose/CI 1C | Implementado |
| Organizações/multi-tenant, equipes, permissões, quotas e convites 2A–2C | Implementado |
| Filiais, CSV de ofertas, onboarding e relatórios 2D | Implementado; métricas não equivalem a vendas |
| Importação CSV de SKUs e campanhas moderadas 4A | Implementado |
| Análise de custos, comparação avançada, modelos, PDF/CSV e ferramentas profissionais | Implementados e gratuitos para qualquer conta (seção 29) |
| Stripe Test, Premium e planos Pro/Business | Removidos em 26/12/2026; tabelas históricas preservadas |
| MFA admin, observabilidade e outbox | Implementados; exigem configuração/monitoramento no ambiente produtivo |
| Restore em ambiente isolado | Comprovado na revisão 6.10; backup remoto/staging produtivo pendentes |
| Leads/CRM, SEO/referral, analytics e dashboard operacional do fundador | Implementados; métricas financeiras reais dependem de dados comerciais |
| Assistência local e contrato de IA | Implementados e testados; LLM externo não ativado |
| Pagamentos, impostos/NFS-e e clientes pagantes | Fora do escopo: o projeto é gratuito |

**Critério:** classificar separadamente código implementado, teste automatizado, Sandbox manual, produção e operação comercial. O sistema pode estar bem estruturado sem estar pronto para lançar.

## 13. Roadmap, riscos e próximos incrementos

**Entregas técnicas existentes:** Fase 0 auditoria; 1A coordenadas sem heurística de micrograus; 1B genéricos e BR-2026-09; 1C CSP/infra/CI; 2A–2D organizações, grants, equipe, filiais e ofertas; 4A catálogo CSV/campanhas; 3 Stripe B2B Test; 1 B2C Premium; Fase 2 de homologação contratual Billing. Há **dois esquemas de numeração de fases** em notas diferentes: seguir o domínio e migration, não o número isolado.

**Prioridade P0:** regras de negócio e isolamento B2B, gates CI/CodeQL, proteção da branch no GitHub, MFA administrativo, monitoramento/alertas de falhas de integração, backup/restore externo, staging e documentação legal. **Próximos incrementos B2B:** testar onboarding de mercado, filial, SKU/genérico, preços/CSV, campanhas, permissões e métricas; leads/CRM, SEO, referral, analytics e assistência local foram acrescentados na revisão 6.10. Os próximos incrementos dependem de staging e validação comercial real.

**Dependências humanas:** domínio/TLS/SMTP, backup real, revisão jurídica dos documentos e piloto regional. Não inventar vendas por métricas de visualização.

**Política do mantenedor:** desenvolver em branch própria com pull request para a `main`, sem criar novas notas `.md` de fase em `docs/` e sem merge na `main` sem pedido expresso. Após cada incremento: revisar código, rodar testes e CI da nova revisão, atualizar a memória central.

## 14. Decisões arquiteturais que não devem regredir

- Backend: regras de cálculo, autorização, preço elegível e limites; frontend não duplica essa lógica.
- Sistema identifica produtos por IDs/slugs estáveis; nome é apresentação, não chave primária de domínio.
- Separar genericidade do catálogo de comercialização por SKU; definir semântica explícita de unidades.
- Persistir snapshots de orçamento/preço para reprodutibilidade; não recalcular retrospectivamente o pago real.
- Alembic é o único processo normal de evolução do banco em ambientes já inicializados.
- Cookies/sessões/CSRF, headers, validação de produção, rate limiting e minimização LGPD precisam de testes.
- Convite público não exige conta, mas edição de RSVP é restrita ao segredo do convidado.
- Geoapify é fonte de descoberta, nunca de preços comerciais próprios.
- Métricas agregadas não armazenam identificadores de usuário e não são sistema de faturamento por clique.
- Seeds e preços BR-2026-09 são estimativas/demonstração; não dados comerciais atuais.
- PWA não implica que mutações funcionem offline.
- Releases antigas podem descrever tecnologia substituída; conferir a implementação atual.

## 15. Contratos operacionais SaaS incorporados das fases

### Organizações (2A, 0009)
`organizacoes` e `organizacao_membros` com papéis `proprietario`, `gestor`, `editor`, `leitor`. Backfill atribui lojas e SKUs somente quando proprietário inequívoco; mantém `usuario_responsavel_id` e preços legados. `POST /api/parceiro/ativar` cria tenant inicial idempotentemente. `GET /api/parceiro/organizacoes` lista memberships ativas. `X-Organizacao-ID` obrigatório se múltiplas organizações (409 sem seleção, 404 para alheia); ID informado no navegador nunca substitui checagem de membership.

### Entitlements B2B e membros (2B/2C, 0010/0011)

> Desde 26/12/2026 não há tiers nem concessões: toda organização tem os números da linha Business (seção 29.2). Locks, contagem de inativos e regras de convite continuam valendo.

| Tier | Lojas | SKUs comerciais | Ofertas (histórico incluído) | Equipe/convites válidos |
|---|---:|---:|---:|---:|
| Free | 3 | 100 | 2.000 | 3 |
| Pro | 20 | 1.000 | 20.000 | 15 |
| Business | 200 | 10.000 | 100.000 | 100 |

Cotas técnicas provisórias e não uma promessa de preço; contam inativos/histórico, bloqueiam criação mas não edição de registros antigos, com lock `SELECT FOR UPDATE` da organização contra corrida (contagem com `FOR UPDATE` só no MySQL, seção 10.1). Admin pode conceder `cortesia_admin` de Pro/Business por até 366 dias, auditada, com CSRF; expira para Free. `GET /api/parceiro/entitlements` devolve uso e limites; `PUT /api/admin/organizacoes/{id}/concessao` controla grants. Convites de equipe usam token aleatório com SHA-256 persistido, validade 7 dias, uso único, e-mail idêntico ao login, revogação e auditoria; `dev_token` só em dev/teste. Proprietário gerencia equipe sem remover a si, gestor só leitores/editores, editor pode gerir ofertas e leitor só consulta. Produção exige SMTP para convites; o painel escolhe tenant em `sessionStorage`.

### Filiais e importação de ofertas (2D, 0012)
`estabelecimentos` são filiais com `codigo_filial` único por tenant, `unidade_matriz` transacional; só admin global aprova/valida estabelecimento. `POST /api/parceiro/importacoes/ofertas` aceita CSV de até **200 linhas/100 KB**, `estabelecimento_id,produto_id,preco` obrigatórios, status e original opcionais, vírgula/ponto decimal, validação por linha, chave idempotente por organização, hash/resumo persistido, não CSV completo. Chave repetida mesmo conteúdo reproduz retorno; conteúdo diferente gera 409. `GET /api/parceiro/filiais`, `PATCH /filiais/{id}`, `GET /onboarding`, `GET /relatorios/comercial` (até 365 dias) medem cadastro, aprovação, catálogo e interações; `vendas_confirmadas/receita_confirmada` nulos sem dados de transação.

### Catálogo SKU e campanhas (4A, 0013)
`POST /api/parceiro/importacoes/catalogo`: CSV até **200 linhas/100 KB**, campos obrigatórios `sku,produto_pai_id,nome,marca,unidade_venda,quantidade_embalagem,unidade_embalagem`, opcionais `ean` (GTIN de 8/12/13/14 dígitos, com dígito verificador válido e unicidade por organização), variante/ativo. Produto pai deve ser genérico ativo, upsert preserva ID/histórico e atualizações não gastam quota de novos SKUs. Erros por linha e savepoints; o tenant e autorização são verificados no servidor. Campanha referencia ofertas próprias `precos.id` existentes, não cria cupons ou valores fictícios. Estados `rascunho → em_revisao → aprovada/rejeitada`, cancelamento, até 50 ofertas e 90 dias, aprovação de admin com auditoria; listagem pública revalida vigência, estoque, oferta e verificação da loja.

### Estabilidade inicial (1A/1B/1C)
1A aceita graus decimais com vírgula/ponto (latitude −90 a 90; longitude −180 a 180), rejeita NaN/infinito e evita converter micrograus ambíguos automaticamente. 1B adiciona `GET /api/produtos/genericos`, `preco_referencia`/data base/unidade explícitos e seletor resiliente; preços BR-2026-09 são orçamento, não ofertas reais. 1C corrige Compose/README, CSP de MapLibre (sem Google antigo), CodeQL e Dependabot; o ruleset `ChurrasPlanProtect` deve ser conferido nas configurações reais do GitHub. Os documentos antigos de 0 e do roadmap registram os 30 blocos de melhoria, dependências e gates; planos/Stripe Test são descritos na seção 8.

## 16. Histórico técnico consolidado dos antigos documentos

Os 21 Markdown de releases antigas e as 14 notas SaaS foram consolidados aqui em vez de mantidos como arquivos concorrentes; o histórico Git permite recuperar versões integrais.

| Documento legado | Informação retida nesta memória |
|---|---|
| ARQUITETURA_V3.md | Fluxos fases 3–6, separação de domínios, papéis e limites do produto |
| CORRECAO_CUSTOS_V6.3.1.md | Custo/divisão parcial, valor pago, seed demo e regressões |
| DEPLOY_DOCKER_V6.3.md | Topologia Caddy/Nginx/MySQL, DNS, migrations, backup e segurança |
| E2E_MYSQL_V6.3.md | Testes MySQL real, Playwright, CI e limitações históricas |
| FRONTEND_V2.1.md | Identidade visual, logos, navegação, layout e validações |
| FRONTEND_V2.2_UNIFICADO.md | Layout unificado, tipografia local, stepper e fonte matemática |
| GEOAPIFY_ADMIN_V6.5.md | Proxy da chave, Places, autocomplete, mapa, admin e scripts |
| INSTALACAO_DEPLOY_V3.md | Ambiente, SMTP, proxy, migrations, parceiros e checklist |
| LGPD_SEGURANCA_V6.3.md | Dados pessoais, cookies, controles e pendências jurídicas |
| PRECOS_REFERENCIA_BRASIL_2026.md | Prioridade de preços, metodologia e versão BR-2026-09 |
| PRODUCTION_READINESS_V6.3.md | Hardening, PWA, CI, E2E, MySQL, produção e limitações |
| RELEASE_NOTES_V6.3.md | Entregas v6.3/v6.3.1 |
| RELEASE_NOTES_V6.4.md | Histórico da integração Google (substituída em v6.5) |
| RELEASE_NOTES_V6.5.md | Migração Google → Geoapify e compatibilidade |
| REVISAO_FRONTEND_V2.3.md | Correções de estado/requests, etapas, UX, escaping e testes |
| REVISAO_V0.2.md | 24 correções do MVP e invariantes de cálculo, dinheiro e schema |
| VALIDACAO_V0.2.md | 67 testes históricos e limitações de MySQL |
| VALIDACAO_V3.md | 83 testes, migrations, 18 tabelas da época, paridade |
| VALIDACAO_V6.3.1.md | 92 testes, 49 itens seed, cálculos/divisão e limitações |
| VALIDACAO_V6.3.md | 90 testes, 21 tabelas e limites dos testes locais |
| VALIDACAO_V6.4.md | 96 testes, integrações mockadas e testes pendentes em ambiente real |

**Notas importantes preservadas das revisões históricas:** a v0.2 registrou 24 correções, entre elas cálculo pela compra em vez da necessidade, distinção entre preço histórico/atual e proteção de snapshots, idempotência por chave_cliente, associação de slug/ID, Decimal em moeda, flag de gelo, limites de pessoas, FK/ORM/schema coerentes, Pydantic v2 e migração de estado localStorage. A v2.3 corrigiu respostas assíncronas fora de ordem, persistência de rascunho, etapa_atual, recuperações de localStorage corrompido, validações de álcool, timeouts, escaping e controle de checkbox durante persistência. As versões 6.3–6.4 fortaleceram LGPD/segurança/admin/CI/PWA e a 6.5 consolidou Geoapify.

**Arquivos preservados fora da consolidação:** docs/assets/LogoChurrasPlan.png e docs/assets/LogoTXTChurrasPlan.png são imagens utilizadas pelo README; não são documentos Markdown e não devem ser removidas.

## 17. Protocolo para registrar o próximo avanço

Em cada entrega, atualizar o cabeçalho com **data, branch, commit, versão API, head Alembic**, e acrescentar sob a seção relevante:
- **O que mudou:** fluxos, APIs, tabelas e decisões realmente implementados.
- **Comprovação:** testes executados, ambientes e resultados verificáveis; distinguir teste local, CI, staging e Sandbox.
- **Compatibilidade:** migrations, comportamento de dados antigos, contratos frontend/API e rollback.
- **Pendências:** riscos, integrações externas, documentação legal ou operacional.
- **Próximo passo:** ação objetiva com critério de aceite.

Manter este documento **um único ponto de entrada** para agentes/assistentes; nunca tratar hipóteses, logs de conversa ou notas históricas como prova automática de código entregue.


## 18. Índice verificável dos 35 arquivos anteriores (histórico Git)

Estes documentos foram retirados da pasta ativa, mas **não foram perdidos**: os links abaixo apontam para a versão original imutável, antes da consolidação. Leia-os somente quando for necessário auditar uma fase. As seções 0–17 prevalecem para o estado atual.

- [docs/ARQUITETURA_V3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/ARQUITETURA_V3.md)
- [docs/CORRECAO_CUSTOS_V6.3.1.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/CORRECAO_CUSTOS_V6.3.1.md)
- [docs/DEPLOY_DOCKER_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/DEPLOY_DOCKER_V6.3.md)
- [docs/E2E_MYSQL_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/E2E_MYSQL_V6.3.md)
- [docs/FRONTEND_V2.1.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/FRONTEND_V2.1.md)
- [docs/FRONTEND_V2.2_UNIFICADO.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/FRONTEND_V2.2_UNIFICADO.md)
- [docs/GEOAPIFY_ADMIN_V6.5.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/GEOAPIFY_ADMIN_V6.5.md)
- [docs/INSTALACAO_DEPLOY_V3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/INSTALACAO_DEPLOY_V3.md)
- [docs/LGPD_SEGURANCA_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/LGPD_SEGURANCA_V6.3.md)
- [docs/PRECOS_REFERENCIA_BRASIL_2026.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/PRECOS_REFERENCIA_BRASIL_2026.md)
- [docs/PRODUCTION_READINESS_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/PRODUCTION_READINESS_V6.3.md)
- [docs/RELEASE_NOTES_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/RELEASE_NOTES_V6.3.md)
- [docs/RELEASE_NOTES_V6.4.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/RELEASE_NOTES_V6.4.md)
- [docs/RELEASE_NOTES_V6.5.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/RELEASE_NOTES_V6.5.md)
- [docs/REVISAO_FRONTEND_V2.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/REVISAO_FRONTEND_V2.3.md)
- [docs/REVISAO_V0.2.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/REVISAO_V0.2.md)
- [docs/SAAS_FASE_0_AUDITORIA_2026-10-08.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_0_AUDITORIA_2026-10-08.md)
- [docs/SAAS_FASE_1_B2C_PREMIUM.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_1_B2C_PREMIUM.md)
- [docs/SAAS_FASE_1A_COORDENADAS.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_1A_COORDENADAS.md)
- [docs/SAAS_FASE_1B_CATALOGO_PRECOS.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_1B_CATALOGO_PRECOS.md)
- [docs/SAAS_FASE_1C_SEGURANCA_INFRA.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_1C_SEGURANCA_INFRA.md)
- [docs/SAAS_FASE_2_HOMOLOGACAO_BILLING.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_2_HOMOLOGACAO_BILLING.md)
- [docs/SAAS_FASE_2A_ORGANIZACOES.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_2A_ORGANIZACOES.md)
- [docs/SAAS_FASE_2B_ENTITLEMENTS.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_2B_ENTITLEMENTS.md)
- [docs/SAAS_FASE_2C_MEMBROS_CONVITES.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_2C_MEMBROS_CONVITES.md)
- [docs/SAAS_FASE_2D_OPERACAO_B2B.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_2D_OPERACAO_B2B.md)
- [docs/SAAS_FASE_3_BILLING_STRIPE_TEST.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_3_BILLING_STRIPE_TEST.md)
- [docs/SAAS_FASE_4A_CATALOGO_CAMPANHAS.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_FASE_4A_CATALOGO_CAMPANHAS.md)
- [docs/SAAS_ROADMAP_PRS.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/SAAS_ROADMAP_PRS.md)
- [docs/STRIPE_TEST_B2B2C_SETUP.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/STRIPE_TEST_B2B2C_SETUP.md)
- [docs/VALIDACAO_V0.2.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/VALIDACAO_V0.2.md)
- [docs/VALIDACAO_V3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/VALIDACAO_V3.md)
- [docs/VALIDACAO_V6.3.1.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/VALIDACAO_V6.3.1.md)
- [docs/VALIDACAO_V6.3.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/VALIDACAO_V6.3.md)
- [docs/VALIDACAO_V6.4.md](https://github.com/ArthurHenrique-eng/ChurrasPlan/blob/208f34954033dc7bb280bdaa72194ba1e37d854c/docs/VALIDACAO_V6.4.md)

## 19. Auditoria dos 30 blocos e evolução de lançamento (11–12/10/2026)

**Base:** `ac039bd`, branch `Saas-ChurrasPlan`. A primeira execução encontrou 166 testes aprovados e um teste de renovação com comparação de datetime UTC sem fuso contra horário local. A comparação foi corrigida com timezone explícito. A numeração abaixo corresponde aos BLOCOS do prompt mestre, não às numerações históricas de fases.

**Critério de conclusão técnica de cada linha:** código integrado, autorização no backend, migration/schema coerentes, teste de aceitação e documentação. Os estados se referem ao escopo descrito na linha. “Implementado e validado” comprova o comportamento técnico na revisão, não prontidão comercial; pendências ampliadas e requisitos externos continuam explícitos. Configuração externa e resultado comercial não são inferidos dos arquivos. P0 bloqueia lançamento; P1 prepara o piloto; P2 é evolução proporcional à demanda.

| Bloco | Estado da entrega | Diagnóstico na base | Evidência e solução na revisão de lançamento | Risco / prioridade | Dependência ou critério adicional |
|---|---|---|---|---|---|
| 01 Billing | Implementado, aguardando integração externa | Sandbox implementado | `services/billing*.py`, routers e testes: StripeClient, RAK Test, webhook autenticado e outbox opcional, reconciliação e ciclo de assinatura | Alto / P0 | Live recusado. Homologar ambiente, preços, impostos e pagamento real antes de vender |
| 02 Entitlements | Implementado e validado | Cotas de lojas/SKUs/ofertas/equipe | `entitlements.py`: helpers centralizados, campanhas e importações mensais, locks; cotas pessoais/profissionais/assistente | Alto / P0 | Confirmar valores comerciais; quotas não são promessa de preço |
| 03 Posicionamento | Implementado e validado | Home focada em cálculo | Home e `parceiros.html` comunicam consumidores, profissionais e mercados locais | Médio / P1 | Validar mensagem com entrevistas reais |
| 04 Planos | Parcialmente implementado | Free/Premium pessoal e Free/Pro/Business empresarial | Preservados, sem criar Prices fictícios; ferramentas profissionais com limites gratuitos e benefícios Premium | Médio / P1 | Plano profissional separado e anuais exigem aprovação comercial |
| 05 Multi-tenant | Implementado e validado | Organizações/equipe/filiais/RBAC | Queries por tenant preservadas; transferência com senha, confirmação e membro ativo, auditada | Alto / P0 | Papéis existentes proprietário/gestor/editor/leitor mantidos; restrição individual por filial depende de necessidade validada |
| 06 Leads/CRM | Implementado e validado | Ausente | `models/growth.py`, `routers/growth.py`: interesse público, anti-spam, UTM limitada, pipeline, atividades e vínculo com organização | Médio / P1 | Atendimento e recrutamento são humanos; não enviar promoções sem preferência |
| 07 SEO | Implementado, aguardando integração externa | Incompleto | `build_seo.py`, robots/sitemap, 8 guias originais, canonical/OG/JSON-LD; exemplos derivados do motor | Médio / P1 | Executar build com domínio real; local/staging permanecem noindex |
| 08 Referral | Implementado e validado | Não instrumentado | Indicações com opt-in, códigos aleatórios, atribuição de cadastro consentida e totais sem identidade dos indicados | Médio / P1 | Não transforma RSVP em contato promocional |
| 09 Analytics | Implementado e validado | Interações simples | Catálogo allowlist, deduplicação, eventos transacionais, quatro funis agregados por contexto/ordem e retenção de planejamentos salvos | Médio / P1 | Consentimento reduz cobertura; não chamar essas contagens de censo de visitantes |
| 10 IA na engenharia | Implementado e validado | Sem instrução central | `AGENTS.md`, instruções Copilot, contribuição e templates protegem cálculos, migrations, CSRF, MFA, tenant e preços | Médio / P1 | Revisões humanas permanecem necessárias |
| 11 Supply chain | Implementado e validado | pip-audit/Bandit/CodeQL/Dependabot | Preservados; actions fixadas por SHA e estratégia de atualização documentada | Alto / P0 | Confirmar scanners e permissões efetivas do GitHub; imagem deve ser auditada no CI |
| 12 Proteção de branch | Bloqueado | Ruleset sem branches/checks | Leitura real do ruleset 23958344: `include=[]` e `required_status_checks=[]`; candidato preservado em `deploy/github-ruleset.json` | Alto / P0 | Aplicação requer revisão do proprietário; regras de restrição de update/creation e assinaturas podem bloquear merges sem bypass apropriado |
| 13 Assistência no produto | Parcialmente implementado | Ausente | Extração local, contrato de provedor simulado, schema estrito, fallback, cotas, minimização e confirmação; resultado calculado pelo motor | Médio / P1 | LLM externo não configurado. Selecionar provedor, credencial, timeout e orçamento antes de ativar |
| 14 Observabilidade | Parcialmente implementado | Headers/request IDs | JSON sem corpos/URLs/segredos, request IDs validados, métricas HTTP p50/95/99 por processo, fila/heartbeat/alertas administrativos | Alto / P0 | Coletor externo/alertas fora do painel exigem infraestrutura; quantis não são distribuídos |
| 15 Filas | Implementado, aguardando integração externa | E-mails síncronos | Outbox cifrada, transacional, lease, retries/backoff/dead-letter e reprocessamento; webhooks assíncronos em produção | Alto / P0 | SMTP entrega ao menos uma vez; falha após envio pode gerar duplicata, nunca promessa de exactly-once |
| 16 Geoapify | Implementado, aguardando integração externa | Timeout básico | Cache limitado, orçamento por processo, concorrência limitada, retry GET, circuit breaker, resposta limitada e coordenadas validadas | Médio / P1 | Limites são por processo; configurar quota da conta no provedor |
| 17 Backup/restore | Parcialmente implementado | Estratégia ausente | `backup_mysql.py`: gzip/AES-256-GCM, chave independente, retenção e restore autenticado antes de importar, somente banco isolado vazio | Alto / P0 | Agendar e copiar para armazenamento independente; restauração real de produção é gate separado |
| 18 MFA | Implementado e validado | Ausente | TOTP cifrado, replay atômico, códigos de recuperação hashed/uso único, troca com senha+segundo fator, auditoria e revogação | Alto / P0 | MFA admin obrigatório em produção; cofre da chave e recuperação assistida são operação humana |
| 19 CSP/frontend | Implementado e validado | CSP parcial | Corrigida herança de headers em JS/CSS/imagens/SW/manifest; nenhuma página/API privada em cache; limites reais de body e Origin | Alto / P0 | Validar proxy/TLS/CSP no domínio final |
| 20 Operação B2B | Implementado e validado | CSV/SKU/campanhas implementados | Acrescentadas prévias sem commit, cotas, feedback e transferência; preservados catálogo/categorias/ofertas/filiais | Médio / P1 | CSV é o formato inicial; XLSX/filas de catálogo somente quando volume justificar |
| 21 Métricas comerciais | Implementado e validado | Views/cliques sem dedup | HMAC por conta/dia/loja/tipo; parceiro recebe apenas agregados; relatórios por filial preservados | Médio / P1 | Não são métricas aptas a faturamento por clique nem prova de venda |
| 22 Marketplace | Implementado e validado | Comparação existente | Preservados motor/otimização, elegibilidade de oferta, referência estimativa e histórico | Alto / P0 | Sem e-commerce multi-loja, logística ou split; escopo do piloto é encaminhamento |
| 23 README/Compose | Implementado e validado | Base corrigida, produção incompleta | Atualizados ambientes/keys/worker, Caddy, comandos e memória; schema SQL acompanha Alembic | Médio / P0 | Nunca executar seed demonstrativo em produção |
| 24 Deploy | Bloqueado | Docker/TLS, sem staging comprovado | Compose com worker e segredo obrigatório; smoke/carga básica; procedimento de build SEO, migration e rollback | Alto / P0 | Domínio, TLS/SMTP, hosting, cofre, staging e smoke externos permanecem gates |
| 25 Qualidade SaaS | Implementado e validado | 167 testes na base | Regressões existentes mais MFA, fila, privacy/growth, profissional, assistente, CSV preview, webhook durável; MySQL/Alembic/E2E | Alto / P0 | Resultados finais abaixo devem citar revisão e ambiente exatos |
| 26 Consentimentos | Implementado, aguardando integração externa | Conta técnica existente | Marketing separado de atendimento; métricas/referral opt-in; exportação/exclusão ampliadas; retenção operacional | Alto / P0 | Bases legais, controlador, subprocessadores e retenções precisam de revisão jurídica real |
| 27 Piloto regional | Parcialmente implementado | Onboarding existente | Landing, CRM/pipeline, checklist preservado e feedback/disposição a pagar por organização | Médio / P1 | Recrutar cerca de 5 açougues + 5 mercados reais; não cadastrar clientes fictícios |
| 28 Fundador | Implementado e validado | Dashboard básico | Aquisição/ativação/funis/retenção/leads/assinaturas sandbox/feedback, custos e alertas; MRR/ARR/CAC/LTV/churn reais nulos | Médio / P1 | Receitas/coortes/custos reais são necessários para calcular indicadores financeiros |
| 29 GitHub | Parcialmente implementado | Manutenção parcial | AGENTS/SECURITY/CONTRIBUTING/CODEOWNERS/PR/issues/Copilot e memória canônica | Médio / P1 | Habilitar private vulnerability reporting e confirmar proprietário/revisão |
| 30 Arquitetura B2B2C | Implementado e validado | Consumer/Business existentes | Professional integrado com dados próprios, propostas e snapshot; serviços Core compartilhados sem reconstrução | Alto / P0 | Monólito modular mantido; provedores externos opcionais continuam explícitos |

### 19.1 Migrations e reversão

- `0018`: MFA/sessão, recuperação, contadores e fila cifrada; índices de consumo e tarefas prontas. Não altera usuários existentes. Downgrade apaga somente novas credenciais/tarefas e a data MFA; exportar antes de reverter.
- `0019`: leads/atividades, eventos mínimos, indicações/atribuição, feedback e custos; índices de status/tempo/titularidade e unicidade de dedup. Sem backfill artificial. Downgrade remove os novos dados de growth.
- `0020`: clientes e propostas pessoais, snapshots imutáveis, favoritos e lembretes; chave idempotente por usuário e FKs de titularidade. Downgrade não remove churrascos/assinaturas.
- `0021`: consumo diário do assistente, sem persistir prompts. Chave composta por usuário/dia, serializada pelo lock do usuário.
- `0022`: titularidade nullable na outbox e HMAC nullable único nas métricas. Mantém registros legados; cascata para tarefas pessoais e deduplicação para novas interações. Reversão preserva tarefas/métricas e remove somente as colunas novas.
- `0023`: EAN deixa de ser globalmente único e passa a ter unicidade por organização; índice global não exclusivo para consulta. Mantém IDs/ofertas e EANs legados. Downgrade recusa duplicatas entre tenants em vez de apagar dados. Testes cobrem compartilhamento entre empresas e colisão dentro do mesmo tenant.

### 19.2 Contratos novos e comportamento

MFA: `GET /api/auth/mfa/status`; `POST /configurar` (senha), `/ativar` (TOTP), `/verificar` (TOTP/recuperação), `/substituir` (senha+segundo fator), `/revogar` (não permitido ao admin quando MFA é obrigatório). As mutações exigem CSRF. As demais APIs falham com `MFA_NECESSARIO` antes da verificação. A UI guia o usuário para `seguranca.html`, inclusive no login privilegiado. O status devolve `verificacao_pendente` (mesma regra de `services/mfa.py::mfa_pendente` que gera o `MFA_NECESSARIO`); a página de Segurança usa esse campo para explicar o bloqueio e qual página será reaberta depois da verificação.

Growth: `POST /api/growth/leads` retorna resposta genérica; honeypot e limites não expõem existência de contato. `POST /api/growth/eventos` aceita somente eventos públicos allowlisted e consentimento explícito. `POST /indicacoes` fornece link de aquisição sem dados privados de eventos. `GET/PATCH /api/admin/growth/leads`, `/dashboard`, `POST /custos` exigem admin e MFA quando aplicável.

Professional: `/api/profissional/clientes`, `/propostas`, `PATCH /propostas/{id}`, `GET /propostas/{id}/pdf`. Cota Free 3 clientes/5 propostas, Premium amplia e autoriza PDF. Proposta exige todos os preços, cliente/evento do mesmo titular e chave idempotente. Margem = `(preco_proposto - custo_estimado) / preco_proposto × 100`; é estimativa, não lucro realizado/documento fiscal. Snapshots não são reescritos ao editar o planejamento.

Retenção: `/api/retencao/favoritos`, `/lembretes`; lembrete somente solicitado, com timezone e data futura até 90 dias, cancelável e sem promoções. Exportação inclui dados profissionais e lembretes. Exclusão cancela/remove tarefas pessoais e exige transferir/encerrar organizações que ainda dependam do proprietário.

Operação: `/api/admin/operacao/metricas`, `/tarefas`, `POST /tarefas/{id}/reprocessar`; nenhuma resposta contém payload da fila. Heartbeat/fila são compartilhados no DB; HTTP/quantis/cache/circuit breaker são por processo. Worker realiza manutenção de retenção: eventos de segurança 7 dias, rate counters 1 dia, analytics/assistente/métricas 90 dias, leads não convertidos 180 dias, lembretes antigos e tarefas concluídas/canceladas 7 dias. Ajustar retenções à operação real e revisar juridicamente.

Prévia CSV: use os endpoints existentes com `?previa=true`; todos os inserts/upserts são revertidos e nenhuma quota mensal/importação é persistida. Os commits normais mantêm compatibilidade e idempotência.

### 19.3 Gates de lançamento e operação

1. **Preparar staging:** banco separado, `AUTO_CREATE_SCHEMA=false`, Alembic, sem seed demonstrativo, domínio/origens/hosts explícitos, HTTPS e secrets fora do Git.
2. **Gerar metadados:** `python scripts/build_seo.py --base-url https://DOMINIO_REAL`. Por padrão, arquivos locais/staging usam noindex. Depois validar robots/sitemap/canonical e ausência de URLs locais no build produtivo.
3. **Cofre:** definir `SECURITY_PEPPER`, `DATA_ENCRYPTION_KEY` compartilhada API/worker e `BACKUP_ENCRYPTION_KEY` independente. Nunca perder chaves cifradas em backups. Gerar chaves fora de logs/repositório.
4. **SMTP/worker/MFA:** verificar cadastro/reset/convite com entrega real, outbox/dead-letter/reprocessamento e segundo fator em todas as contas administrativas. Trocar autenticador exige senha + fator/código de recuperação.
5. **Gateway:** Caddy encaminha `/api/*` diretamente ao backend e demais rotas ao Nginx. Isso preserva HTTPS no backend e evita o loop causado por reescrever `X-Forwarded-Proto` para HTTP no segundo proxy. Banco/backend não expõem portas públicas no Compose produtivo.
6. **Billing:** defaults desligados, chaves `sk_test_`/`rk_test_` e webhook Test. Não inserir Live nesta revisão; é um gate explícito de implementação/homologação, com preços, contratos e requisitos fiscais. Sandbox nunca vira receita real no dashboard.
7. **Backup:** agendar diariamente `python scripts/backup_mysql.py backup --directory CAMINHO_INDEPENDENTE --retention-days 14`, copiar ciphertext+manifest para armazenamento independente e guardar chave em cofre. Meta inicial RPO 24h/RTO 4h é hipótese operacional, não SLA medido. Restaurar em DB vazio `churrasplan_restore_*`, validar tag, Alembic, contagens, app e apenas então planejar recuperação produtiva.
8. **Smoke/carga:** `python scripts/smoke.py https://DOMINIO_REAL`; carga básica `python scripts/load_smoke.py https://STAGING --requests 30 --concurrency 3`. A carga usa calculadora sem persistência, nunca checkout ou mutações financeiras.
9. **Entrega:** backup antes da migration; rodar upgrade uma vez sob coordenação; trocar imagens, smoke e monitorar. Rollback de aplicação usa imagens anteriores identificadas por commit. Downgrade de schema que apaga dados exige exportação/plano de reversão; não executá-lo automaticamente em produção.
10. **GitHub:** revisar `deploy/github-ruleset.json` na interface/API da conta. A configuração inclui main e checks reais, preserva regras existentes; avaliar bypass e restrições de update/creation para evitar bloqueio permanente. Não foi aplicada silenciosamente.
11. **Legal/comercial:** definir responsável/controlador e contatos, revisar políticas/contratos/LGPD/subprocessadores/tributos, recrutar parceiros reais, conferir ofertas e registrar disposição a pagar. Controles técnicos e testes não substituem essas decisões.

### 19.4 Evidências desta execução

Os resultados locais da revisão estão registrados na seção 19.5. Os resultados do GitHub Actions devem citar o commit exato e o ambiente; não reutilizar um pipeline anterior como comprovação de uma revisão posterior.

`0023` preserva IDs/ofertas e troca unicidade global do EAN por unicidade dentro do tenant; novas entradas validam GTIN e dígito verificador. O downgrade bloqueia quando EANs já são compartilhados entre empresas, sem apagar registros. EANs legados inválidos não são apagados automaticamente.

Cenários financeiros em `/api/admin/growth/cenarios` usam hipóteses fornecidas pelo administrador; custos ficam consultáveis por competência em `/custos`. A simulação não cria clientes, assinaturas ou receita. Leads fornecem ao administrador um link de descadastro para incluir em mensagens autorizadas; o descadastro não é revertido pelo reenvio anônimo do formulário. Alterar a preferência autenticada da conta também atualiza o lead do mesmo e-mail. Não reutilizar os números antigos ou um CI de outro commit como evidência de prontidão. O estado correto até esses gates é **pré-lançamento/piloto**, não produção comercial certificada.

Datas de API sem offset em campos de timestamp conhecidos são UTC e normalizadas com `Z` no cliente. Offsets explícitos e campos textuais são preservados. Isso evita exibir eventos/expiração de assinatura três horas fora do horário no Brasil. MySQL dos ambientes Docker usa `+00:00`; no PostgreSQL a API fixa `UTC` em cada conexão (seção 10.1).

O proprietário pode encerrar uma organização gratuita com senha+confirmação; isso desativa lojas/ofertas e membros e permite excluir a conta. Organização com assinatura existente exige confirmação do término remoto. Logs de acesso Nginx/Uvicorn produtivos são desativados para não registrar query strings com tokens. Erros frontend usam catálogo técnico mínimo, sem mensagens, stack, URLs ou PII, separado de analytics.

Liveness tem limite em memória por processo para continuar funcionando sem DB. As demais rotas usam limite persistido/atômico; readiness confirma o banco e falha com 503 quando indisponível. Limites mais estritos se aplicam a autenticação e ações sensíveis.

### 19.5 Evidência local fechada e limites de prontidão

Ambiente: Python 3.12, MySQL **8.0.46 real** isolado, Chromium **143.0.7499.4**, Nginx 1.24 usado na QA local. CI utiliza MySQL 8.4 e as imagens versionadas do repositório; são ambientes distintos.

- Backend: **213 aprovados** na suíte completa, incluindo consentimento, propriedade, encerramento, telemetria e transporte Stripe; testes críticos suplementares também aprovados. O CI da entrega permanece o gate da revisão publicada.
- MySQL: **13 aprovados**, `alembic check` sem operações pendentes, migração do parceiro/loja/oferta legado, downgrade até 0008 e upgrade até 0024, backfill conferido.
- Navegador: **13 fluxos aprovados**, incluindo os anteriores e mobile/lead, MFA, assistente com confirmação e analytics opt-in.
- Frontend: **35 HTML** e JavaScript/SW verificados, testes Node de formulários/catálogos/tenants/operação/CSP/billing e datas UTC aprovados.
- Smoke: health/readiness/home/parceiros/robots/sitemap/manifest aprovados. Carga básica de 30 requests, concorrência 3, sem gravar eventos: mediana aproximada 25 ms e p95 aproximado 40 ms no ambiente isolado, **não um SLA de produção**.
- Restore: backup gzip/AES-256-GCM restaurado em banco vazio `churrasplan_restore_ci`, tag validada antes do SQL, Alembic e contagens de usuários/eventos/produtos/outbox/versionamento conferidos. Não comprova backup remoto ou recuperação de produção.
- QA visual: desktop 1440 e mobile 390 sem overflow; heads CSP/nosniff conferidos em JS/CSS/logo/manifest/SW. A QA corrigiu o banner de métricas que cobria o botão do planejador e o autosave que sobrescrevia a aplicação do assistente.
- Dependências: `pip-audit` não encontrou vulnerabilidades conhecidas; Bandit no nível alto sem achados. CodeQL/imagens/CI exigem a execução da revisão enviada ao GitHub.

**Avaliação:** implementação técnica adequada para homologação/piloto controlado, com gates explícitos. Não atribuir 9–10/10 a faturamento Live, observabilidade externa, staging, backup remoto, proteção efetiva de branch ou operação comercial sem essa evidência. O próximo incremento é aplicar configuração de staging e homologar esses gates com dados e credenciais reais.

### 19.6 Roadmap residual, dependências e decisões

- **P0 — antes de exposição pública:** aplicar proteção efetiva de main após revisar bypass; preparar staging isolado, domínio/TLS, cofre, SMTP/worker/MFA e alertas externos; agendar backup independente e comprovar restore no ambiente; revisar políticas/contatos/requisitos legais. Para venda recorrente, implementar e homologar a ativação Live com preços, contratos e obrigações fiscais aprovados. Não usar chaves Live nesta revisão.
- **P1 — durante piloto autorizado:** recrutar parceiros reais, medir primeira oferta/ativação/valor percebido, registrar feedback e custos reais; confirmar grade de planos, limites e periodicidade. Funis/coortes financeiras e indicadores SaaS confiáveis dependem de eventos e faturamento reais. Selecionar LLM externo apenas com provedor, credencial, custo máximo e timeout aprovados; a extração local funciona sem essa etapa.
- **P2 — somente com evidência de demanda:** plano profissional independente e documentos personalizados, segmentação/coortes avançadas, importação XLSX/assíncrona para grandes catálogos, limites individuais por filial e agregação distribuída de métricas/quota Geoapify. Microserviços, checkout multi-loja, split e logística estão descartados nesta etapa por complexidade sem necessidade comprovada.

A revisão não executou contatos comerciais, serviços pagos, alteração da proteção de main, deploy real, transações Live nem transmissão de dados a LLM. O próximo incremento executável fora deste ambiente é homologação de staging com configuração fornecida pelo proprietário. Requisitos externos não são marcados como concluídos por existir um script.

### 19.7 Funis e retenção consultáveis

A migration `0024` adiciona `contexto_tipo`/`contexto_hash` nullable a `eventos_produto`, com índice composto por tipo, timestamp, hash e etapa. Usa HMAC da sessão consentida por dia em B2C e do tenant em B2B; não persiste identificadores brutos nem adiciona vínculo usuário/sessão. Eventos antigos permanecem sem contexto, sem backfill artificial. O downgrade remove somente essas duas colunas e o índice, preservando os eventos. Schema SQL e testes MySQL conferem estrutura, consulta e ordem.

`GET /api/admin/growth/dashboard?dias=30` oferece funis de planejamento e descoberta B2C, ativação e entrega de valor B2B. Cada etapa exige o mesmo contexto e timestamp igual/posterior ao da etapa anterior, dentro de 1–90 dias. Conversão inicial = quantidade na etapa / quantidade na primeira etapa; conversão anterior usa a etapa anterior; abandono observado = quantidade anterior − quantidade atual. Denominador zero produz `null`, não zero percentual. A resposta/painel retornam agregados, sem hashes ou identidades. Primeira impressão/clique B2B são registrados transacionalmente somente para lojas próprias ativas/verificadas; cada tenant gera uma vez por evento na janela de retenção.

B2C conta sessões consentidas por dia, não pessoas. A deduplicação por etapa/dia não distingue vários planejamentos na mesma sessão; entradas diretas, etapas anteriores à janela e jornadas entre dias não entram no mesmo funil. Cadastros, leads e billing são contagens operacionais separadas: não inferir vínculo entre um visitante consentido e uma conta ou empresa. Eventos de trial/upgrade/downgrade são observados no estado remoto reconciliado; billing continua Test, sem inferir receita ou prova de pagamento real.

Retenção de planejamentos salvos = contas atualmente ativas que criaram planejamento em ambas as janelas consecutivas / contas atualmente ativas com planejamento na janela anterior. Retorna base, contas atuais, retornos, percentual e média de planejamentos por conta com evento no período. Contas excluídas não são identificadas. Essa métrica não mede visitas, RSVP, edições, satisfação ou churn financeiro. Coortes financeiras avançadas permanecem dependentes de dados comerciais reais.

### 19.8 Evidência de entrega no GitHub

**Código testado:** commit `8b3112a48bd7d271a858a1925e59c982043d6434`, branch `Saas-ChurrasPlan`, API 6.10.0, Alembic `20261012_0024`.

| Verificação | Resultado | Evidência |
|---|---|---|
| CI principal | Success em todos os seis jobs | [Run 38195317834](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317834) |
| Backend SQLite | 213 aprovados; 2 avisos de depreciação conhecidos de Starlette/httpx/anyio | Job Backend unit/integration (SQLite), no run acima |
| MySQL 8.4 real | 13 aprovados; Alembic sem drift; downgrade até 0008/upgrade 0024 e backfill legado aprovados | Job MySQL 8 real + Alembic |
| Frontend/SEO/schema | Checks Node/HTML/CSP/datas e geração determinística aprovados; 53 tabelas alinhadas ao ORM | Jobs Frontend static checks e Backend unit/integration |
| Docker/headers | Compose, build de backend/frontend, configuração Nginx e CSP/nosniff nos assets aprovados | Job Docker configuration and images |
| E2E | Todos os 13 fluxos aprovados em Chromium/MySQL no CI | Job E2E Chromium + MySQL |
| Segurança estática | pip-audit e Bandit aprovados | Job Security audit |
| CodeQL | Success em Python e JavaScript/TypeScript | [Run 38195317935](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317935) |
| Imagens de aplicação | Success em backend e frontend; bloqueia vulnerabilidades HIGH/CRITICAL com correção disponível | [Run 38195317810](https://github.com/ArthurHenrique-eng/ChurrasPlan/actions/runs/38195317810) |

O primeiro scan encontrou correções Alpine disponíveis para libexpat, pcre2 e tiff na imagem Nginx. `apk upgrade --no-cache` na construção aplica essas atualizações; o scan repetido passou. Isso não certifica ausência de vulnerabilidades desconhecidas ou de severidades não abrangidas pelo gate. O CI inicial também revelou duas incompatibilidades nos testes novos: cadastro direto na origem estática sem proxy e expectativa de nome completo em uma saudação que usa somente o primeiro nome. Foram corrigidas no teste sem alterar o contrato do produto; os fluxos posteriores passaram.

QA adicional do painel do fundador: quatro funis e retenção renderizados em 1440/390 px, sem erros de JavaScript ou overflow horizontal do documento; tabelas mantêm rolagem interna em telas estreitas. Base sintética isolada usada somente para QA, sem representar clientes reais. Backup/restore permanece comprovado no ambiente local isolado da seção 19.5.

**Estado final:** código entregue e verificações técnicas aprovadas para homologação/piloto. Os requisitos P0 externos da seção 19.3 continuam obrigatórios antes de lançamento comercial; os runs acima não validam SMTP/TLS/backup remoto, faturamento Live, proteção aplicada de main, operação jurídica ou recrutamento de parceiros.

## 20. Frontend: design system Brasa (27/11/2026)

**Estado:** IMPLEMENTADO e publicado (PR #50, merge em 27/11/2026). **Visual SUBSTITUÍDO pela seção 21 (Padrão 3d, 30/11/2026):** as cores Brasa, a fonte Archivo, a comanda serrilhada e o service worker v7.0.0 descritos aqui são histórico. Continuam valendo as correções de JavaScript, o login com a API dormindo, a publicação na Vercel, as reservas de espaço e as regras de acessibilidade de 20.3 a 20.6.

### 20.1 Direção visual

- A linguagem vem do próprio churrasco: brasa e carvão, papel kraft de açougue e a comanda de balcão. Os tokens ficam em `css/ds.css`: `--brasa-*` (ação principal, `#a62210`), `--vinho-*`, `--kraft-*` (superfícies quentes), `--carvao-*` (texto e áreas escuras), `--fumaca-*` (texto secundário), `--aco-*` (informação), `--erva-*` (sucesso), `--brilho-*` (atenção) e `--perigo-*` (erro).
- Uma família tipográfica: Archivo variável (`fonts/archivo-latin-var.woff2`, pesos 400–800, larguras 75–100%, SIL OFL 1.1 em `fonts/Archivo-LICENSE.txt`). Quantidades e preços em destaque usam `.tag-number` (largura 75%, peso 800, algarismos tabulares), como numa etiqueta de balança. Rótulos em caixa de frase, sem caixa alta. A fonte não é pré-carregada: o primeiro desenho usa as faces `Archivo Fallback` (Arial, Liberation Sans ou Arimo locais com `size-adjust` e métricas medidas no Chromium com o texto real das páginas), e a troca pela Archivo não muda as quebras de linha.
- Elemento de assinatura: a comanda (`.ticket`, borda serrilhada por máscara; a sombra fica no invólucro `.ticket-shadow`) com listras de grelha (`--grill`). Aparece no resultado, na lista de compras, no convite, nos exemplos dos guias e na página de parceiros; o restante da interface fica sóbrio.
- Movimento só responde a ações (menu, valor que muda, aviso, impressão da comanda). `@media (prefers-reduced-motion: reduce)` em `ds.css` neutraliza animações e transições.

### 20.2 Arquivos

| Arquivo | Páginas ou papel |
|---|---|
| `css/ds.css` | tokens, base, tipografia, botões, campos, comanda, cabeçalhos, rodapés, mensagens e utilitários; carregado por todas as páginas |
| `css/pages/home.css` | `index.html` |
| `css/pages/planner.css` | `planejamento`, `carnes`, `bebidas`, `extras`, `resultado` |
| `css/pages/account.css` | `login`, `cadastro`, `recuperar-senha`, `redefinir-senha`, `verificar-email`, `minha-conta`, `seguranca`, `preferencias` |
| `css/pages/workspace.css` | `parceiro`, `profissional`, `admin`, `operacao`, `onde-comprar` |
| `css/pages/commercial.css` | `planos`, `parceiros` |
| `css/pages/content.css` | `convite`, `privacidade`, `termos`, `cookies`, `offline`, `guias/*` |
| `js/ui.js` | melhoria progressiva: menu móvel (`[data-nav-toggle]`), `aria-current` no link da página, cabeçalho ao rolar, índice de seções (`[data-section-index]`), destaque de valores que mudam, preenchimento de sliders e avisos flutuantes (`[data-toast]`) |
| `assets/logo-*.webp` | ícone (96/192 px) e marca (320/480 px) em WebP; os PNG mestres continuam em `assets/` |

`scripts/build_seo.py` gera `guias/*.html` com o mesmo cabeçalho e rodapé. O `--base-url` padrão vem de `PUBLIC_APP_URL`; para regenerar sem alterar canônicos, passe `--base-url` explicitamente (o repositório usa `http://localhost:8080`).

### 20.3 Contratos preservados e mudanças

**Preservado:** ids, `name`, atributos `data-*`, textos usados pelos E2E, rotas, ordem dos scripts, chamadas de API, CSP sem script inline (`script-src 'self' https://cdn.jsdelivr.net`), MapLibre 5.24.0 pelo jsDelivr e o fluxo de checkout Stripe Test.

**JavaScript (apresentação e correções):**
- Templates passam a usar as classes do design system. Códigos internos ganham rótulos de exibição (plano, status de assinatura e fatura, papel, status de proposta e tarefa); os valores enviados à API não mudaram.
- `api.js`: `mensagemErroApi` transforma `detail` estruturado (lista de validação, `mensagem`, `LIMITE_MEMBROS_ATINGIDO`, `RECURSO_PLANO_NECESSARIO`) em texto legível; `erro.body` continua com o corpo completo.
- `auth-pages.js`: link de redefinição ou verificação com token cortado (422 de validação no campo `token`) mostra uma instrução em vez de JSON; o 422 da regra de senha continua mostrando a mensagem da API.
- Login com a API dormindo (plano gratuito do Render, que desliga a API depois de 15 minutos sem uso e leva cerca de um minuto para religar): `auth-pages.js` esperava a checagem de sessão (`/api/auth/me`, até 15 s) antes de ligar os formulários, então "Entrar" nesse intervalo recarregava a página sem enviar o login. Agora os formulários são ligados primeiro, e a checagem de sessão roda depois. Login, cadastro, recuperação, redefinição e verificação de e-mail chamam `aguardarApiDisponivel()` (`api.js`) antes de enviar: ela consulta `/api/health` a cada 3 s por até 90 s, aceita só o JSON `status: "ok"` (502/503/504 do proxy ou página HTML de espera não contam) e é dispensada quando a API respondeu nos últimos 5 minutos. Depois de 2 s de espera aparece o aviso "Conectando ao servidor. Quando ele fica um tempo sem uso, isso pode levar até um minuto.", o botão fica com `.is-loading` e, se a API não responder em 90 s, a mensagem pede para tentar de novo em alguns minutos. Sem rede, o erro continua imediato. `#auth-message` ganhou `aria-live="polite"`.
- Correções: `event.currentTarget` guardado antes do primeiro `await` em `admin.js`, `preferencias.js` e `conta-retencao.js` (virava `null` e quebrava o reset do formulário ou a reativação do botão); o índice de seções de `ui.js` só regrava atributos que mudaram (evita laço infinito do `MutationObserver`); `seguranca.js` confirma a ativação do MFA com mensagem; `operacao.js` esconde o painel e mostra aviso a quem não é administrador (a API continua negando o acesso).
- `offline.html`: "Tentar novamente" usa `data-recarregar`, tratado em `pwa.js`, porque o `onclick` inline era bloqueado pela CSP.
- `carnes.js`, `bebidas.js`, `extras.js`: cada item é um `<label>` clicável por inteiro; o percentual de carne ganha `aria-label`. `onde-comprar.js`: cores dos marcadores seguem os tokens e os botões de ordenação expõem `aria-pressed`.

**Removido:** os 13 CSS anteriores (`style`, `index`, `planejamento`, `carnes`, `bebidas`, `extras`, `resultado`, `planos`, `saas`, `integracao-v3`, `production-v63`, `unified-core`, `unified-home`) e as fontes DM Sans, Lora e Manrope. Nenhum arquivo do repositório as referencia.

**Estabilidade e desempenho (revisão final):**
- Conteúdo que o script monta depois do primeiro desenho tem espaço reservado: `.steps:empty` (etapas), `.lista-carnes:empty`, vagas `.item-placeholder` no HTML das listas de bebidas e extras (uma por item do catálogo), esqueleto 6 + 1 na grade de indicadores da operação, `#fundador-limitacoes:empty` e `.app-main.workspace { min-height: 100vh }` nos painéis, que mantém o rodapé abaixo da dobra.
- Até 380 px, `.btn` quebra o rótulo em vez de alargar a página (barra fixa do planejamento em 320 px).
- Acessibilidade: as áreas roláveis das tabelas da administração têm nomes próprios (`Tabela de usuários`, `Tabela de estabelecimentos`) e as tabelas de funis da operação ganharam `tabindex="0"`, `role="region"` e nome, para rolagem por teclado.

**Service worker `churrasplan-v7.0.0`:** pré-carrega `ds.css`, os CSS das páginas seguras (home, planner, content), a fonte Archivo, os logos WebP e `ui.js`; a ativação apaga os caches `churrasplan-*` anteriores. `scripts/validate_frontend.py` falha quando um caminho de `STATIC_ASSETS` ou `SAFE_PAGES` não existe (um único ausente impede a instalação) e quando um link `pagina.html#ancora` aponta para id inexistente. No CI, a checagem de cabeçalhos do Nginx usa `ds.css`, o logo WebP e a fonte.

**Publicação na Vercel:** `FrontEnd/vercel.json` fixa `"framework": null` e `FrontEnd/.vercelignore` tira do deploy `Dockerfile`, `nginx.conf` e `security-headers.conf`. O build da Vercel vinha tratando o projeto como container (preset Container, que detecta o `Dockerfile` feito para o Docker Compose): montava a imagem Nginx a cada deploy e a enviava ao Vercel Container Registry. Em 27/11/2026 o repositório de imagens chegou ao limite e todo deploy passou a falhar no push ("repository has reached the maximum allowed number of images"). Com a mudança, o site sai como estático pela CDN, com os cabeçalhos e o proxy de `/api` definidos no `vercel.json`; o container continua sendo usado no Docker Compose e no CI.

### 20.4 Regras para novas telas

1. Carregar `css/ds.css` e um único arquivo de `css/pages/`, reaproveitando o grupo mais próximo antes de criar outro.
2. Usar tokens (`var(--…)`) em vez de cores soltas; texto secundário em `--fumaca-500` ou mais escuro, para manter contraste AA.
3. Botões com `.btn` mais `--primary`, `--secondary` ou `--ghost`; um botão primário por área.
4. Nenhum `<script>` inline nem atributo `on*=`: a CSP bloqueia. Comportamento novo vai em arquivo JS, ligado por `data-*`.
5. `ds.css` aplica `li + li { margin-top: .25em }`; listas em grid devem zerar essa margem.
6. Página nova em `SAFE_PAGES` precisa ter seu CSS em `STATIC_ASSETS`; o validador confere se os arquivos existem.
7. Conferir 320, 390 e 1440 px sem rolagem horizontal, foco visível por teclado e `prefers-reduced-motion`.
8. Conteúdo montado por script não pode empurrar o que já está na tela: reservar a altura final (vagas no HTML ou `:empty` com `min-height`).
9. Não pré-carregar a fonte. As faces `Archivo Fallback` cobrem a troca; um peso ou largura novo precisa caber nas faixas delas.

### 20.5 Evidências (27/11/2026, ambiente local)

- Checks do job Frontend static checks (`node --check`, datas, origem da API, `validate_frontend.py`, coordenadas, parceiro, CSP): todos aprovados.
- Páginas redesenhadas conferidas no Chromium em 1440 e 390 px, sem rolagem horizontal até 320 px. Fluxos manuais incluídos: planos com aviso de checkout cancelado; convite com RSVP "talvez", restauração após recarregar e estado sem código; onde comprar sem mapa; páginas legais com menu móvel e preferências de cookies; "Tentar novamente" da página offline.
- E2E Chromium (`e2e/`, 13 fluxos): 12 aprovados na execução completa. O fluxo do parceiro falhou só porque o SQLite local, criado com `AUTO_CREATE_SCHEMA` e sem as migrations de dados, não tinha a categoria "Limpeza"; depois de aplicar nesse banco os dados da migration 0007, ele também passou.
- Service worker: instala com 19 entradas; com a rede desligada, `privacidade.html` abre do cache já estilizada e `/guias/index.html` e `/admin.html` caem em `offline.html` estilizada.
- Acessibilidade: axe-core 4.10.2 (WCAG 2.0/2.1/2.2 A e AA e boas práticas) em 28 páginas, a 1440 e 390 px, com sessão de parceiro e de administrador nas áreas logadas: nenhuma violação depois das correções acima. O banner de consentimento aberto também passou.
- Responsividade: 28 páginas em 320, 360, 390, 768, 1024 e 1440 px sem rolagem horizontal do documento e sem erro de JavaScript.
- Desempenho, comparado com a `main` no mesmo servidor com gzip, 390 px, rede de 150 ms e 1,6 Mbit/s e CPU 4x mais lenta (mediana de 5 cargas): imagens de 243–292 KB para 17 KB por página (logos WebP; parceiros tinha 49 KB), fontes de 24–98 KB para 56 KB, CSS de 12–27 KB para 14–18 KB e evento `load` de 1,1–2,6 s para 0,8–1,1 s. O salto de layout (CLS) caiu em carnes (0,694 → 0), extras (0,717 → 0), bebidas (0,207 → 0,016), minha conta (0,140 → 0,005), resultado (0,115 → 0,044) e planejamento (0,028 → 0); as demais páginas ficam abaixo de 0,035. O LCP caiu em resultado (2,25 → 1,06 s), minha conta (1,82 → 0,66 s), parceiro (3,15 → 0,64 s) e carnes (2,02 → 0,66 s). O primeiro desenho (FCP) ficou entre 0,60 e 0,72 s, até 0,12 s acima da `main` em planos, parceiros e profissional; na home, a entrada animada da comanda leva o LCP a cerca de 0,95 s (era 0,69 s).
- Login com a API dormindo (Playwright interceptando a API local): antes da correção, clicar em "Entrar" 1 s depois de abrir a página recarregava para `login.html?` e o `POST /api/auth/login` nunca saía. Depois, com a API presa por 40 s, respondendo 502 por 40 s ou servindo uma página HTML por 30 s, o login sai assim que `/api/health` responde e a conta abre em até 0,2 s; com a API fora do ar, a mensagem de falha aparece aos 91 s e o botão volta. Com a API acordada, o login não consulta `/api/health` (a resposta de `/api/auth/me` já marca a API como acordada), e senha errada mostra a mensagem da API. Recuperação de senha e verificação de e-mail também esperam a API e concluem quando ela acorda.
- Limite: o CDN do MapLibre é bloqueado neste ambiente, então mapa, tiles e popups reais não foram verificados; só o estado sem mapa. As medições são de laboratório local, não de usuários reais.

### 20.6 Pendências

- Revisão visual humana no PR e no preview da Vercel antes do merge.
- Vercel, no painel (opcional): apagar as imagens antigas do repositório `dockerfile` no Container Registry do projeto, que deixam de ser usadas, e trocar o Framework Preset para Other, para o painel refletir o `vercel.json`.
- A Política de Privacidade ainda cita Google Maps/Places, mas o backend usa somente Geoapify e o mapa é MapLibre; revisar o texto jurídico.
- `planos.js` mostra nomes de variáveis `STRIPE_PRICE_*` quando um preço não está configurado; convém escondê-los em produção.
- `FrontEnd/Dockerfile`: `RUN apk upgrade --no-cache` numa camada cacheável pode reaproveitar pacotes antigos em builds com cache.
- `sitemap.xml`, `robots.txt` e os canônicos estão gerados com `http://localhost:8080`, e `robots.txt` bloqueia a indexação (`Disallow: /`). A Vercel publica `FrontEnd/` como está, sem build; antes de abrir a indexação, rodar `scripts/build_seo.py --base-url` com a URL pública e publicar o resultado. Situação anterior a esta revisão.


## 21. Frontend: design system Padrão 3d (30/11/2026)

**Estado:** IMPLEMENTADO na branch `claude/project-thread-i1j8fc`, com PR para `main` aguardando revisão do Arthur; VALIDADO localmente conforme 21.5. Substitui o visual Brasa da seção 20. A mudança é de apresentação: API, rotas, schema, cálculos, autorização, Stripe Test, Geoapify/MapLibre e telemetria continuam com os mesmos contratos.

### 21.1 Direção visual

- Fonte da direção: o design system "Padrão 3d" do Arthur (tokens e componentes do artefato que ele indicou em 29/11/2026). Sóbrio, editorial, humano e preciso: base neutra quente, acento terracota controlado e pouca decoração.
- Cores em `css/ds.css` com os nomes do Padrão 3d. Tema claro: `--fundo-principal #f8f5f0`, `--superficie #fffdf9`, `--superficie-elevada #ffffff`, `--texto-principal #24211e`, `--texto-secundario #665f58`, `--borda #d8d0c7` (só decorativa), `--borda-controle #8f857b` (contorno de campos e controles), `--marca-acento #a64b32`, `--sucesso`, `--atencao`, `--erro` e `--informacao`, mais véus derivados por `color-mix` (`--acento-veu`, `--sucesso-veu`…).
- O acento marca CTA, link, item selecionado, anel de foco e pequenos pontos de atenção. Nunca preenche áreas grandes.
- Tema escuro: segue o aparelho (`prefers-color-scheme: dark`), com `--fundo-principal #171614` e acento `#d97858`. A profundidade vem da superfície elevada e de um contorno de 1 px (`--contorno-card`), não de sombra. As páginas trocam o logotipo por `assets/logo-wordmark-escuro-*.webp` com `<picture>` e declaram `theme-color` para cada tema.
- Tipografia: Newsreader variável nos títulos (`--font-display`, pesos 400–600) e Inter variável na interface e nos números (`--font-sans`, algarismos tabulares onde há quantidade ou preço). Escala `--tipo-display` a `--tipo-rotulo`, com os valores de celular e os de tela grande a partir de 768 px. Rótulos em caixa de frase, sem caixa alta e sem rótulo decorativo acima dos títulos.
- Raios: `--raio-pequeno` 4 px (selos, dicas e indicadores), `--raio-controle` 6 px (campos e botões), `--raio-card` 10 px, `--raio-container` 16 px. Sombras `--sombra-1` (controles e cards leves), `--sombra-2` (menus e cards elevados) e `--sombra-3` (diálogos). Tabelas de painel não têm sombra.
- Elemento de assinatura: volumes isométricos que mostram quantidades (`js/volume.js`). Cada item vira um prisma com altura proporcional ao número exibido, em kg ou litros. Aparece em dois lugares: em miniatura, um por linha da folha de contas da página inicial, e como diagrama no resumo do resultado, com os números calculados pelo backend. O resto da interface fica quieto.
- Página inicial, "A conta à mostra" (escolhida pelo Arthur em 30/11/2026 entre três propostas de primeira tela): abaixo do título, uma folha de contas com os seletores de adultos e crianças na cabeça, uma linha por item (carne, bebidas, carvão, gelo) com a regra escrita com os números da turma ("12 adultos × 0,40 kg + 2 crianças × 0,20 kg") e o total, e no pé a nota das regras e o botão "Planejar para N pessoas". Substitui a primeira dobra dividida (texto à esquerda, diagrama à direita).
- Movimento: os volumes sobem uma vez quando aparecem na tela (360 ms) e respondem a um clique em 200 ms; mudança digitada não anima. Todo `:hover` fica dentro de `@media (hover: hover) and (pointer: fine)`, para não grudar depois de um toque no celular, e não há deslocamentos decorativos. Animações de interface ficam abaixo de 300 ms, e `prefers-reduced-motion: reduce` desliga todas.

### 21.2 Arquivos

| Arquivo | Papel |
|---|---|
| `css/ds.css` | tokens do Padrão 3d (claro e escuro), fontes, base e componentes. Os nomes curtos antigos (`--bg`, `--surface`, `--text`, `--primary`, `--sh-1`, `--r-md`, `--s-4`…) continuam como apelidos dos tokens novos, para os scripts e estilos de página |
| `css/pages/*.css` | os mesmos sete grupos da seção 20.2, refeitos sobre os tokens novos |
| `js/volume.js` | novo: `VolumeChurrasco.montar(figure, itens)` desenha o SVG na largura real do palco (1 unidade = 1 px, rótulos no tamanho do texto da interface) e devolve `atualizar(itens, { animar })`. A altura do palco é reservada no CSS antes do script rodar; o desenho desconta o padding do palco. `VolumeChurrasco.miniaturas(lista, itens)` desenha um prisma pequeno em cada `[data-miniatura]` da folha de contas da página inicial, todos na mesma escala, com o mesmo movimento |
| `js/home-unificado.js` | folha de contas da página inicial: adultos e crianças (1 a 500 pessoas no total) reescrevem a regra e o total de cada item, com as bases do backend para almoço de 4 horas e perfil normal (objeto `REGRAS`, em gramas e mililitros, para a conta escrita sempre fechar). `BackEnd/Python/tests/test_regras_home.py` confere essas bases com as funções de cálculo do servidor. Os números só vão para o rascunho quando a pessoa clica em "Planejar para N pessoas" |
| `fonts/newsreader-var.woff2`, `fonts/inter-var.woff2` | subconjunto latino, SIL OFL 1.1 (`Newsreader-LICENSE.txt`, `Inter-LICENSE.txt`). Substituem a Archivo, removida |
| `assets/logo-wordmark-escuro-*.webp`, `.png` | logotipo com "Plan" claro, para o tema escuro |
| `404.html` | novo: página "Esta página não existe." com cabeçalho e rodapé do site, o endereço aberto (preenchido pelo `ui.js`) e três saídas: início, planejador e guias. Usa só caminhos absolutos, porque a Vercel a serve no lugar de qualquer endereço inexistente, em qualquer pasta, com status 404; no Nginx do Docker, `error_page 404` no bloco `location /` faz o mesmo (arquivo estático ausente continua com a resposta curta) |
| `DESIGN.md`, `.impeccable/design.json` | registro do design system como foi entregue (tokens, tipografia, componentes, movimento e regras), tirado do código de `FrontEnd/` |

### 21.3 Contratos preservados e mudanças

**Preservado:** ids, `name`, atributos `data-*`, textos usados pelos E2E, rotas, ordem dos scripts (`volume.js` entra antes do script que o usa), chamadas de API, CSP sem script inline, MapLibre 5.24.0 pelo jsDelivr e o checkout Stripe Test. As únicas remoções de ids são as da página inicial, que só o `home-unificado.js` usava e foi reescrito junto: a demonstração antiga (`demo-*`) e, com a folha de contas, `volume-demo`, `volume-demo-titulo` e `volume-demo-detalhe`. Continuam `hero-convidados` (agora o formulário da folha), `hero-adultos`, `hero-criancas`, `hero-planejar`, `link-continuar`, `volume-demo-resumo` e os botões `data-contador`/`data-passo`.

**Resultado (`resultado.html`, `resultado.js`):**
- O resumo passa a ter "Pessoas" (com a linha "12 adultos e 2 crianças") e "Custo por pessoa" (com "Compra estimada de R$ …" ou "Estimativa parcial: N itens sem preço"), ao lado do diagrama "Consumo estimado".
- O diagrama usa os números do backend: `carne_total_kg`; bebidas somando `quantidade_necessaria` dos itens de bebida em litros; `carvao_necessario_kg` quando `carvao_ativo`; e o gelo (`produto_slug` `gelo`). Itens que não estão no churrasco ficam fora do desenho.
- `#bloco-carne` e `#bloco-carvao` continuam na página como texto acessível do diagrama ("2,60 kg, compra de 3,00 kg"), junto com `#volume-bebidas` e `#volume-gelo`. A legenda explica que o diagrama mostra a necessidade, e a tabela, a compra em embalagens inteiras.
- A divisão de despesas usa o contador com botões de menos e mais (`#divisao-menos`, `#divisao-pessoas`, `#divisao-mais`).
- Unidades em litro aparecem como "L" na tabela, na lista de compras e nas bebidas (`bebidas.js`).
- A linha abaixo do título e os selos de restrição usam singular e plural de verdade ("1 adulto", "12 adultos", "2 vegetarianos") no lugar de "adulto(s)".
- O campo com o link do convite ganhou `aria-label` ("Link do convite para os convidados"); antes não tinha nome acessível.
- Em tela grande (a partir de 1000 px), "Pessoas" e "Custo por pessoa" formam um único painel alinhado ao topo do diagrama.
- O card "Custos" mostra quanto vai em cada categoria (carnes, bebidas, carvão…, na ordem da tabela de itens, com "(parcial)" quando falta preço de algum item) e o total. O custo por pessoa fica só no resumo do topo, para o mesmo número não aparecer duas vezes.
- "Dividir o valor" passa a falar de quem paga: "Valor por pagante" e a linha "Dividido entre 2 das 14 pessoas, sobre a estimativa completa.". O contador continua começando em 2 (fixado pelo E2E), e a tela não contradiz mais o custo por pessoa do resumo.

**Ajustes da revisão final de acabamento:**
- Aviso de métricas (`analytics.js`): a página inicial reserva um lugar no fluxo logo abaixo da folha de contas (`[data-consent-slot]`), e na primeira visita o aviso entra ali, em qualquer largura, em vez de flutuar sobre a folha (no computador, texto e botões numa linha; no celular, um botão por linha). Aberto pela página de cookies ou pela área da conta, ele continua fixo na parte de baixo da tela, perto de quem clicou. Nos dois casos tem papel de região (`role="region"`), para não ficar como `aside` dentro de outra região, e "e-mails" não quebra no hífen. "Permitir métricas" e "Somente essenciais" têm o mesmo peso visual (decisão do Arthur em 30/11/2026): o terracota fica só na ação da página, e a escolha fica mais neutra para o consentimento.
- Botão "Instalar ChurrasPlan" (`pwa.js`): sai do canto da tela e vai para o rodapé (coluna da marca nas páginas públicas, rodapé curto nas áreas de app), como botão secundário. Flutuando, cobria o botão principal da página inicial no celular e a barra fixa "Continuar" do planejamento.
- Cards "Para negócios" da página inicial: título e texto no lugar do rótulo pequeno.
- `planos.js`: sem preço do Stripe configurado, o card mostra só "Indisponível no teste" (texto do E2E); a nota abaixo aparece apenas quando acrescenta algo, como "Disponível na cobrança mensal.". Falha ao consultar o catálogo mostra "Não foi possível consultar os preços agora.". Nomes de variáveis e erros da API vão só para o console, e a nota de carregamento "Consulta do sandbox em andamento." saiu.
- Página inicial, planos e parceiros terminam com o mesmo respiro antes do rodapé (80 px no celular, 96 px a partir de 1000 px), sem somar a margem do rodapé. O título principal de parceiros usa o tamanho h1 do sistema, com até 20 caracteres por linha.
- Diagrama: carvão e gelo usam cores derivadas dos tokens (`--volume-carvao`, `--volume-gelo`) nos dois temas.

**Outras mudanças de JavaScript:**
- `index.js`: "Continuar planejamento" só pula a etapa 1 quando o rascunho já tem tipo de evento, porque a página inicial pode gravar só a quantidade de convidados. O atalho diz "(1 pessoa)" no singular e aparece pelo atributo `hidden`, sem estilo inline. No celular, com um planejamento em andamento, ele ocupa o lugar da nota das regras no pé da folha, para a folha continuar cabendo na primeira tela.
- `carnes.js`: a barra de percentual usa `--texto-principal` e fica `--sucesso` em 100%.
- `icons.js`: ícones `plus` e `minus`.
- `minha-conta.js` e `onde-comprar.js`: saem os rótulos decorativos acima dos títulos.
- Plurais: `script.js` ganha `contar(quantidade, singular, plural)` ("1 saco", "3 sacos", "0 itens"), usado no lugar de "saco(s)", "adulto(s)", "pessoa(s)", "item(ns)", "estabelecimento(s)", "cadastro(s) atribuído(s)", "tentativa(s)" e "rolo(s)" em `carnes.js`, `bebidas.js`, `extras.js`, `resultado.js`, `minha-conta.js`, `conta-retencao.js`, `onde-comprar.js` e `operacao.js`; o verbo concorda junto ("1 item ainda está sem preço"). `parceiro-equipe.js` tem a própria versão (`quantos`), porque roda isolado em `scripts/test_partner_organizations.mjs`.
- Backend (`routers/churrascos.py`): os avisos de restrição ("1 convidado vegetariano", "2 convidados não consomem carne bovina") e o `aviso_precos` ("1 de 3 itens tem valor; 2 itens ainda não entraram no total") concordam com o número. `tests/test_plurais_avisos.py` fixa as frases.
- `ui.js`: na 404, mostra o endereço aberto (`[data-endereco-atual]`, por `textContent`); sem script, a frase continua inteira sem ele.
- `scripts/build_seo.py`: os guias ganham trilha de navegação (Início › Guias de churrasco) no lugar do rótulo acima do título, logotipo para o tema escuro e `theme-color` por tema.

**Verificação em duas etapas em card obrigatório (pedido do Arthur em 30/11/2026):** antes, a resposta `MFA_NECESSARIO` da API mandava a pessoa para `seguranca.html?next=…`, e cada link da conta voltava para lá até ela confirmar o código, o que parecia defeito.
- `api.js`: `requisitar` passa a envolver `requisitarUmaVez`. Com `MFA_NECESSARIO`, abre o card de `ChurrasPlanSegundoFator` na própria página e refaz a mesma requisição depois da confirmação. Várias requisições bloqueadas ao mesmo tempo esperam o mesmo card.
- O card é um `<dialog>` modal (`.segundo-fator`, em `ds.css`) que não fecha sem resposta: `closedby="none"`, o Esc é cancelado e, se o navegador fechar mesmo assim, ele reabre. A página atrás fica inerte. A outra saída é "Sair da conta", que encerra a sessão e leva ao login com o `next` da página atual. O campo aceita o código do aplicativo ou um código de recuperação (`/api/auth/mfa/verificar`), e o erro aparece no próprio card.
- Administrador ainda sem autenticador (com `MFA_REQUIRED_ADMIN`) vê o card "Ative a verificação em duas etapas", com "Ativar agora" para `seguranca.html?next=…`, porque o cadastro pede a senha e mostra a chave.
- `auth-pages.js`: depois do login, o card abre por cima da página de login, e a pessoa segue para o `next` depois de confirmar.
- Segurança: com a sessão pendente, o mesmo card abre por cima da página. O formulário de código da página (`#mfa-confirmar`) só aparece no cadastro de um autenticador, junto da chave, com o rótulo "Código do aplicativo autenticador", porque a ativação não aceita código de recuperação. O título passou de "Confirme que é você." para "Proteja sua conta.".
- A PR #55, ainda aberta, acrescenta `verificacao_pendente` ao status; `seguranca.js` usa esse campo quando ele existe (`status.verificacao_pendente ?? !status.verificado_em`).

**Service worker `churrasplan-v8.0.0`:** pré-carrega as duas fontes novas, o logotipo escuro e `volume.js` no lugar da Archivo; a ativação apaga os caches `churrasplan-*` anteriores.

**CI:** a checagem de cabeçalhos do Nginx no job de build do container passa a pedir `/fonts/inter-var.woff2`, porque a Archivo foi removida.

### 21.4 Regras para novas telas

As regras 1 a 8 da seção 20.4 continuam valendo, com estas trocas e acréscimos:

1. Cor só por token do Padrão 3d (`--fundo-principal`, `--superficie`, `--texto-secundario`, `--marca-acento`…). Texto secundário em `--texto-secundario`, que passa de 4,5:1 nos dois temas.
2. Toda cor nova precisa funcionar nos dois temas. Não usar branco ou preto fixos em fundos; usar `--superficie-elevada` ou `color-mix` com tokens.
3. `--borda` só para separar; contorno de campo, controle e item clicável usa `--borda-controle`.
4. Cards com `--raio-card` e `--sombra-1` ou borda, não os dois fortes juntos. Selos com `--raio-pequeno` e sempre com texto, nunca só cor.
5. Hover dentro de `@media (hover: hover) and (pointer: fine)`. Sem animação decorativa em loop nem deslocamento no hover.
6. Volumes isométricos só onde há quantidade real para comparar, com a lista `.volume__fallback` dentro do `<figure>` trazendo os mesmos valores em texto.
7. Não pré-carregar as fontes. As faces `Inter Fallback` e `Newsreader Fallback` cobrem a troca sem mudar a quebra das linhas; um peso novo precisa caber nas faixas delas.

### 21.5 Evidências (30/11/2026, ambiente local)

- `scripts/validate_frontend.py`: "OK: 36 HTML verificados" (35 páginas e a 404). `node --check` em todos os `FrontEnd/js/*.js` e no `sw.js`, e os 9 `scripts/*.mjs` do CI: aprovados. `scripts/build_seo.py` regenera os guias sem diferença em relação aos arquivos do commit.
- Ids, `name`, atributos `data-*` e a ordem dos scripts comparados com a `main` em todas as páginas por script: só os `demo-*` da página inicial saíram.
- API e banco locais (PostgreSQL 16) com uma conta criada só para a verificação: fluxo completo do planejador até o resultado, com água, refrigerante, cerveja e gelo; painel de convite; minha conta, preferências, segurança, onde comprar, profissional, parceiro e, com papel de administrador nesse banco local, admin e operação. Capturas em 390 e 1440 px nos temas claro e escuro, sem erro de JavaScript.
- Acessibilidade: axe-core 4.10 (WCAG 2.0/2.1/2.2 A e AA) em 15 páginas públicas, nas quatro etapas do planejador com o resultado e em 9 telas logadas (resultado com convite, minha conta, preferências, segurança, onde comprar, profissional, parceiro, admin e operação), a 1440 e 390 px, nos temas claro e escuro: nenhuma violação depois das correções. O axe não mede estados de hover; o contraste do botão discreto (`.btn--ghost`) no hover do tema escuro foi corrigido à parte (acento sobre o véu do acento dava 3,8:1; agora `--marca-acento-forte`, 5,1:1).
- Primeira tela da página inicial com a folha de contas (`impeccable first-viewport`, 390×844 e 1440×900): a folha aparece inteira nos dois tamanhos, na primeira visita e com planejamento em andamento (a 390×844 ela termina em 838 e 841 px), e nada flutua por cima dela. A 360×800 o título fica em duas linhas e o botão termina em 793 px. Sem rolagem lateral em 320, 390, 768, 1024, 1280 e 1440 px; abaixo de 360 px os dois contadores ficam um por linha.
- Volumes em miniatura: mesma escala nas quatro linhas e altura proporcional ao valor; em turmas pequenas a escala cresce até o menor bloco ter 3 px, então com 1 pessoa os quatro volumes se distinguem (bebidas, gelo, carne, carvão) e, a partir de cerca de 9 pessoas, crescem e encolhem com os botões de mais e menos até 16 pessoas, no celular e no computador. Capturas lado a lado em `.impeccable/review/home-c/escala-*.png` (fora do Git).
- Folha de contas: axe-core sem violações a 1440, 390 e 320 px nos dois temas; a conta escrita fecha em todos os casos testados (1 pessoa, só crianças, 101 pessoas com 126,25 L, 500 pessoas), com singular e plural; o resumo para leitores de tela sai 700 ms depois do último ajuste; valor digitado não anima e `prefers-reduced-motion` desliga a subida dos volumes. `tests/test_regras_home.py` (10 casos) falha se uma base da home divergir do servidor.
- Revisão independente de acabamento sobre as capturas, em duas rodadas: a primeira pediu 8 ajustes; a segunda conferiu o que ficou pendente (divisão de despesas, custo por pessoa repetido, notas dos planos, botões do aviso no celular, respiro antes do rodapé). Os ajustes estão em 21.3.
- Revisão independente da folha de contas: a primeira rodada pediu 3 ajustes (nota curta para a folha fechar na primeira tela do celular, aviso de métricas fora da folha no computador, volumes legíveis em turmas pequenas); a segunda aprovou os dois primeiros e pediu que os volumes do celular voltassem a responder aos botões, o que levou o alvo do volume no celular a 32 × 52 px.
- Depois dos ajustes finais: axe-core sem violações em 19 páginas, a 1440 e 390 px, nos dois temas; nenhuma página principal com rolagem lateral ou texto vazando a 360 px.
- Todos os estilos carregam até o fim no navegador (contagem de regras de cada CSS conferida no Chromium).
- Página 404 servida como a Vercel serve (status 404 para endereço inexistente), aberta em `/guias/nao-existe/abc`, em um endereço com espaço e em um de 121 caracteres: estilos, fontes e imagens carregam pelos caminhos absolutos, o endereço aparece decodificado e quebra sem rolagem lateral, e o axe-core não aponta violações a 1440, 390 e 320 px nos dois temas. Os testes do backend que cobrem os avisos (`test_fases_3_a_6.py`, `test_integracao_churrascos.py`, `test_regras_home.py` e `test_plurais_avisos.py`, 59 casos) e `scripts/test_partner_organizations.mjs` passam.
- Card da verificação em duas etapas, com a API local (SQLite, `MFA_REQUIRED_ADMIN=true`): no login, o card abre com o foco no campo; Esc duas vezes e clique fora não fecham; código vazio e código errado mostram a mensagem no card; um código de recuperação segue para minha conta. Em minha conta, 5 requisições bloqueadas abriram um só card, os links do menu atrás ficaram inertes e a página carregou sem erro depois da confirmação. Na Segurança, o card abre com a sessão pendente e o status recarrega depois da confirmação. "Sair da conta" leva ao login com o `next` da página, e `/api/auth/me` passa a responder 401. Administrador sem autenticador vê o card de cadastro em minha conta e no admin, e "Ativar agora" leva a `seguranca.html?next=minha-conta.html`. Card no centro da tela a 1440 e 390 px nos dois temas, com contraste de texto de pelo menos 6,28:1. O E2E novo `test_mfa_pede_codigo_em_card_obrigatorio_na_propria_pagina` e o `test_mfa_configuracao_codigo_e_recuperacao_na_interface` passam localmente.
- Limite: o CDN do MapLibre continua bloqueado neste ambiente, então o mapa real não foi verificado. Os testes E2E e o build do container rodam no CI do PR.

### 21.6 Pendências

- Revisão visual do Arthur no site publicado: em 30/11/2026 ele autorizou o merge sem esperar a revisão, para conferir à noite, já no ar.
- Decisão de produto: a divisão de despesas do resultado começa em 2 pagantes mesmo num churrasco de 14 (`resultado.js`, `Math.min(total, dados.dividir_entre || 2)`), porque o E2E fixa o valor inicial 2 (2 → 3 depois de um clique). A tela já deixa claro que é o valor por pagante; começar no total de convidados fica para o Arthur decidir.
- `verificar-email.html` mantém o título "Verificando..." depois de um erro; convém trocar o título junto com a mensagem. Situação anterior a esta revisão.
- As pendências de 20.6 (Política de Privacidade, nomes `STRIPE_PRICE_*` em `planos.js`, `apk upgrade` no Dockerfile, canônicos `localhost:8080` com `noindex`) continuam abertas.

## 22. Correções dos botões da área de conta (28/11/2026)

**Problema relatado:** em produção, depois da migração para o Neon, os botões da conta (Minha conta, Profissional, Abrir, planos) levavam sempre para Segurança. Os logs do Render mostraram `/api/auth/me` 200 e todas as outras rotas da conta 403, o padrão de `MFA_NECESSARIO`: conta de administrador sem segundo fator confirmado na sessão. A exigência (`MFA_REQUIRED_ADMIN=true` em produção, validada na inicialização) foi mantida; o que faltava era a página explicar o bloqueio.

**O que mudou:**
- `GET /api/auth/mfa/status` ganhou `verificacao_pendente` (campo novo; os demais não mudaram). `exigir_mfa` e o status usam a mesma função `mfa_pendente`.
- `seguranca.html`/`seguranca.js`: o status diz o que fazer ("Sua conta é de administrador…" ou "Digite o código do seu aplicativo autenticador para continuar."), fica em âmbar enquanto houver pendência e verde só com a sessão verificada (classes `.mfa-status--pendente`/`--ok`, com os tokens `--atencao`/`--sucesso` do Padrão 3d, no lugar do `:has(#mfa-configurar[hidden])`). Quando a pessoa chega por redirecionamento (`?next=`), o aviso `#mfa-contexto` diz qual página será reaberta. "Voltar para minha conta" fica oculto enquanto a verificação estiver pendente, porque levava de volta para Segurança.
- `minha-conta.js`: "Cancelar" e "×" do diálogo de exclusão de conta ganharam `formnovalidate`; antes, os campos obrigatórios impediam o fechamento (só Esc fechava).
- `conta-retencao.js`: o lembrete tem aviso próprio (`#lembrete-aviso`); antes, "Lembrete agendado" e os erros apareciam no quadro "Indicar o ChurrasPlan". Sem planejamento salvo, o seletor e "Agendar lembrete" ficam desabilitados com a instrução.
- `b2c-fase1.js`: "Exportar PDF/CSV" baixa por `ChurrasPlanAPI.exportarPlanejamento` (respeita `API_BASE_URL`; erro aparece na página em vez de navegar para JSON cru). `requisitar` aceita `comoArquivo: true` e devolve `Blob`. O download usa `baixarArquivo` (`script.js`), também usado por "Exportar meus dados".

**Comprovação (local, SQLite + Chromium, antes do Padrão 3d; refeita depois do merge com a `main` em 30/11/2026):** `pytest tests` 225 aprovados (2 testes novos de `verificacao_pendente`); checks do job Frontend static checks aprovados; roteiro no navegador: admin sem 2FA redirecionado com aviso, ativação e retorno a Minha conta, novo login com código de recuperação e retorno a Profissional, conta comum sem aviso, diálogo de exclusão, lembrete com e sem planejamento, exportações (PDF/CSV com resposta simulada e 403 real).

**Depois do card de segundo fator (PR #59, 30/11/2026):** o código da sessão passou a ser pedido no card por cima da página, sem redirecionar para Segurança. O aviso `#mfa-contexto` ficou só no caminho que ainda chega com `?next=`: administrador sem autenticador que tocou em "Ativar agora". O texto diz para cadastrar o autenticador abaixo e que, depois de guardar os códigos de recuperação, a pessoa volta para a página de origem ("Guardei os códigos. Continuar").

**Pendências:** o diálogo de valor pago de `resultado.js` usa o mesmo padrão de botão "Cancelar" sem `formnovalidate`; com um valor inválido digitado (por exemplo negativo), o cancelamento também fica bloqueado. Não foi alterado nesta entrega.

## 23. Correções da auditoria de segurança da API (01/12/2026)

**Origem:** auditoria da `main` em `47803bb` pedida pelo proprietário. Teste em produção apenas passivo (headers, CORS, respostas sem login). Duas falhas altas e várias médias/baixas; todas corrigidas no mesmo PR, sem migration nova.

**O que mudou:**
- **Planejamento sem login (alta, IDOR):** `GET/PUT/DELETE /api/churrascos/{id}`, `PATCH /api/churrascos/{id}/divisao`, `GET /api/lista-compras/{id}` e `PUT /api/lista-compras/item/{id}` passaram a exigir, para planejamentos sem dono, o cabeçalho `X-Chave-Planejamento` com a `chave_cliente` (UUID gerado pelo navegador). Sem a chave certa a resposta é 404, para não revelar se o id existe. Planejamentos com dono continuam restritos ao dono ou admin. Regra única em `services/acesso_planejamento.py` (comparação em tempo constante, também usada em `/vincular`). O frontend (`js/api.js`) envia a chave de `EstadoChurrasco` nessas rotas. Consequência: um planejamento sem login só abre no navegador que o criou; para levar a outro aparelho, a pessoa entra na conta e vincula.
- **Limites que dependiam do IP (alta):** o IP vem de `X-Forwarded-For`, que pode ser forjado chamando direto o host do Render. Foram acrescentados limites por conta, sem IP: falhas de login por e-mail (`RATE_LIMIT_LOGIN_ACCOUNT_FAILURES`, 20 em 15 min), falhas de 2FA por usuário (`RATE_LIMIT_MFA_ACCOUNT_FAILURES`, 10), pedidos de recuperação por e-mail (`RATE_LIMIT_FORGOT_PASSWORD_PER_ACCOUNT`, 5) e um teto global de escritas públicas por minuto (`RATE_LIMIT_GLOBAL_PUBLIC_WRITES_PER_MINUTE`, 300). Um login certo não conta como falha. Os contadores HTTP de minutos passados e os eventos de segurança vencidos são apagados pelo próprio limitador, no máximo a cada 5 minutos por processo, sem depender do worker.
- **Senha de confirmação:** configurar, revogar ou substituir 2FA, excluir a conta, transferir e encerrar organização usam `confirmar_senha_atual` (`services/seguranca.py`), com limite de erros por conta (`RATE_LIMIT_REAUTH_ACCOUNT_FAILURES`, 5).
- **Enumeração de e-mails:** com verificação de e-mail obrigatória (padrão em produção), o cadastro de um e-mail já usado devolve a mesma resposta 201 de um cadastro novo, sem dados da conta (`AuthOut.usuario` ficou opcional), e o dono do e-mail recebe um aviso. Sem verificação obrigatória (dev/E2E) o 409 continua. O login com e-mail inexistente roda o Argon2 contra um hash descartável, para o tempo de resposta não revelar se a conta existe.
- **Cookies e sessão:** SameSite configurável (`COOKIE_SAMESITE`, padrão `lax`), porque o site chama `/api` pelo próprio domínio (rewrite da Vercel). `none` só se a API for chamada direto por outra origem. O logout apaga os cookies com os mesmos atributos. Sessão sem uso por `SESSION_IDLE_DAYS` (padrão 7) expira antes dos 30 dias; o último uso é gravado no máximo uma vez por hora.
- **Documentação interativa:** `/docs`, `/redoc` e `/openapi.json` fechados em produção (`API_DOCS_ENABLED`, padrão false em produção e true nos outros ambientes).
- **Rotas públicas:** `GET /api/estabelecimentos` lista só lojas ativas, paginada (`pagina`, `por_pagina` até 200) e sem `usuario_responsavel_id`/`organizacao_id`; o parâmetro `apenas_ativos` saiu e `GET /api/estabelecimentos/{id}` devolve 404 para loja inativa. `GET /api/precos` aceita `limite` (padrão 200, máximo 500) e mostra a fonte `painel-parceiro:<id>` como `painel-parceiro`. O frontend não usava essas rotas públicas.

**Comprovação (local, SQLite + Chromium, 01/12/2026):** `pytest tests` 257 aprovados, incluindo 15 testes novos em `tests/test_seguranca_api_auditoria.py`; checks do job Frontend static checks aprovados; E2E local 13 de 14 aprovados. O que falhou (`test_parceiro_seleciona_genericos_apos_ativacao`) depende da categoria "Limpeza" criada pela migration `0007`, ausente quando o banco local é criado sem Alembic; no CI o E2E roda com `alembic upgrade head` em PostgreSQL.

**Compatibilidade:** sem migration. Planejamentos sem login criados antes desta versão continuam abrindo no navegador que os criou, porque a chave já estava no `localStorage`. Um link com o id de um planejamento sem login, aberto em outro navegador, passa a dar 404. Variáveis novas têm padrões seguros e aparecem em `.env.production.example` e `.env.docker.example`; os docker-compose não as repassam.

**Limite conhecido:** os limites por IP continuam forjáveis por quem chama direto o host do Render. A correção completa exige que a API só aceite tráfego da Vercel (cabeçalho secreto adicionado por um proxy ou middleware) ou um IP confiável no `--forwarded-allow-ips`; ficou para decisão do proprietário.

## 24. Frontend: experiência imersiva 3D e tema Hybrid (17/12/2026)

**Estado:** EM PRODUÇÃO desde 17/12/2026 (PR #68, squash `43c2f55` em `main`; fases P1 a P4 do pedido "CHURRASPLAN IMMERSIVE 3D EXPERIENCE"), VALIDADO localmente conforme 24.7. Os modelos desenhados em código (24.1) e as fontes Newsreader e Inter foram trocados depois: veja a seção 25. A mudança é de apresentação: API, rotas, schema, cálculos, autenticação, 2FA, Stripe Test, PWA e telemetria mantêm os mesmos contratos. O relatório da fase P0 (auditoria e preservação) está no documento "Design 3D ChurrasPlan: relatório P0", fora do repositório.

### 24.1 Decisões

- **Three.js r187 (0.187.0, MIT) hospedado no próprio site**, num recorte com só os 33 nomes usados (`vendor/three-0.187.0/three.min.js`, 627 KB, cerca de 157 KB com gzip). Nada vem de CDN em tempo de execução, e a CSP continua `script-src 'self' https://cdn.jsdelivr.net` (o jsDelivr segue só para o MapLibre).
- **Sem GSAP, Lenis e Lottie.** GSAP foi avaliado (o pedido o citava) e não entrou: revelação ao rolar, mola, contadores e o mapa de rolagem do 3D cabem em IntersectionObserver, Web Animations e CSS, sem 46 KB a mais e sem a licença própria do GSAP. Lenis troca a rolagem nativa e prejudica leitores de tela e teclado. Lottie não tem uso aqui.
- **Sem Draco, Meshopt e KTX2.** Esses decodificadores usam WASM, e a CSP não tem `'wasm-unsafe-eval'`; abrir a política por efeito visual foi descartado. Os modelos usam `KHR_mesh_quantization` (posições em int16, normais em int8), que o GLTFLoader lê sem decodificador.
- **Modelos gerados no repositório**, não baixados nem desenhados à mão: `scripts/3d/gerar-modelos.mjs` monta churrasqueira, espetos (picanha, linguiça, pão de alho, queijo coalho, coração), carvão, pratos, bebidas, gelo, saco de carvão, carrinho, fachada de loja e pinos com geometria do Three.js e grava dois kits: `assets/3d/v1/churrasco.glb` (144 KB, 5.888 vértices, carregado com a página) e `mercado.glb` (108 KB, 4.561 vértices, carregado quando a pessoa rola até o segundo capítulo). Sem texturas: as cores vêm dos materiais e do tema.
- **Tema escolhido pela pessoa:** automático (segue o aparelho), claro ou escuro, mais "Efeitos 3D e animações" ligados ou não, no botão Aparência de todos os cabeçalhos. A escolha fica em `localStorage` (`churrasplan.tema`, `churrasplan.efeitos`). Movimento reduzido no sistema sempre desliga os efeitos.
- **Canvas único e fixo atrás da página** (`.palco-3d`, `z-index: -1`, `pointer-events: none`). As seções reservam "janelas" (`.palco-janela[data-palco-foco]`) por onde a cena aparece; a câmera desloca a lente (`setViewOffset`) para centralizar o objeto do capítulo na janela visível. O texto, os formulários e os links continuam no DOM, acima do canvas.

### 24.2 Arquivos

| Arquivo | Papel |
|---|---|
| `js/core/tema.js` | novo, no `<head>` de todas as páginas, sem `defer`: grava `data-tema`, `data-tema-preferencia`, `data-efeitos` e `data-palco` em `<html>` antes da primeira pintura (a CSP não permite script inline). Desenha o botão Aparência (popover nativo, com alternativa para navegador sem popover), troca o tema com revelação circular por View Transition, sincroniza logotipo e `theme-color` com a escolha e avisa as cenas pelo evento `churrasplan:aparencia`. Expõe `window.ChurrasPlanTema` e `window.ChurrasPlanCapacidade` |
| `js/core/movimento.js` | novo, com `defer` em todas as páginas menos `offline.html`: movimento por perfil (intenso nas páginas públicas, contextual no planejador e no resultado, discreto na conta, nos painéis, no login e no pagamento), contadores `[data-contar]` e a entrada do palco 3D (`main[data-palco-cena]`) |
| `js/3d/three.js` | lista única dos nomes do Three.js usados no site; os módulos 3D importam só daqui |
| `js/3d/motor.js` | `Palco`: renderizador (alfa, NeutralToneMapping, sombras PCF), ambiente RoomEnvironment pré-filtrado, laço só com a cena visível, compilação de shaders antes de mostrar, qualidade adaptativa por tempo de quadro, perda de contexto, limite de 2 contextos por página e descarte |
| `js/3d/carregador.js`, `descarte.js`, `qualidade.js`, `luzes.js`, `particulas.js`, `camera.js`, `interacao.js` | carga dos kits GLB com cache por arquivo; descarte de geometrias, materiais e texturas; níveis "alto" e "medio"; luzes que seguem as cores do tema (lidas dos tokens CSS); brasas e fumaça em shader de pontos; enquadramento por capítulo; paralaxe do mouse, arrasto para girar a churrasqueira e balanço leve no toque |
| `js/3d/cenas/home.js` | a história da página inicial em cinco capítulos (24.4) |
| `vendor/three-0.187.0/` | recorte do Three.js e `LICENSE` (MIT). Ver `vendor/README.md` |
| `assets/3d/v1/*.glb` | os dois kits de modelos |
| `css/ds.css` | tokens Hybrid, tema escuro por atributo e por media query, efeitos reduzidos, botão Aparência, revelação, texto cinético, luz e inclinação de cartões, botões magnéticos, canvas do palco e View Transitions entre páginas |
| `css/pages/home.css` | janelas do palco por capítulo; no desktop, a primeira dobra em duas colunas (folha à esquerda, churrasqueira à direita) e a folha por consulta de contêiner |
| `index.html` | `data-palco` na tag de `tema.js`, `data-palco-cena="home"` no `<main>`, título em palavras para o texto cinético, janelas do palco e nova ordem das seções: churrasco, cardápio, como funciona, lista de compras, para negócios |
| `js/home-unificado.js` | depois de cada mudança na folha, publica os números já calculados (`window.ChurrasPlanContaHome` e o evento `churrasplan:conta`) para a cena 3D. Nenhuma regra mudou |
| `sw.js` | v9.0.0; pré-carrega `tema.js` e `movimento.js`; pastas versionadas (`/vendor/<nome>-<versão>/`, `/assets/3d/v<n>/`) servidas do cache primeiro; o resto do código continua indo à rede a cada visita |
| `vercel.json`, `nginx.conf` | `/vendor/` e `/assets/3d/` com `Cache-Control: public, max-age=31536000, immutable`; GLB com `Content-Type: model/gltf-binary`. CSP inalterada |
| `manifest.webmanifest` | `background_color` e `theme_color` nos tons do Padrão 3d |
| `scripts/3d/` | ferramentas de build, fora do deploy: `construir-vendor.mjs` (esbuild 0.28.2) e `gerar-modelos.mjs`; `npm run verificar` refaz os dois e compara byte a byte com o que está no repositório |
| `scripts/test_tema.mjs`, `scripts/test_palco_3d.mjs` | testes novos (24.7), no job "Frontend static checks" do CI e em `scripts/test_all.*` |
| `scripts/build_seo.py`, `guias/*.html` | o modelo dos guias passa a carregar `tema.js` e `movimento.js`; guias regerados |

### 24.3 Quem recebe 3D

`tema.js` decide antes da primeira pintura se a página reserva as janelas do palco (`<html data-palco="sim">`). Recebe 3D o aparelho com efeitos ligados, sem movimento reduzido, sem economia de dados nem rede 2g, com pelo menos 2 GB de memória e 2 núcleos (quando o navegador informa) e com WebGL 2 acelerado. Na página com palco, na primeira visita, um contexto WebGL 2 de teste é aberto com `failIfMajorPerformanceCaveat` (recusa renderização por software) e fechado; o resultado fica em `churrasplan.webgl` (`"1:<quando>"` ou `"0:<quando>"`, a recusa é testada de novo depois de 30 dias). Assim a decisão sai antes da pintura e o espaço reservado não some depois.

Nível "alto" (mouse, 4 GB e 4 núcleos ou mais): sombras reais, até 2× de densidade de pixels, 240 brasas e 16 sopros de fumaça. Nível "medio" (toque ou aparelho menor): mancha de sombra desenhada, até 1,5×, 110 brasas e 8 sopros. Se os quadros passam de 25 ms em duas janelas seguidas, a cena reduz a densidade de pixels, depois tira as sombras, depois corta as partículas pela metade (nas nuvens já montadas, só as primeiras são desenhadas, por `setDrawRange`).

Sem 3D (efeitos desligados, movimento reduzido, WebGL recusado, contexto perdido ou falha de carga) a página fica com o layout anterior: as janelas não ocupam espaço, o fundo volta a ser opaco e todo o conteúdo aparece sem animação. Se o renderizador falhar depois de uma sonda bem-sucedida, a cena é descartada, as janelas somem e a recusa fica guardada para a próxima visita.

Teste local: `?efeitos3d=forcar` em `localhost` ou `127.0.0.1` aceita WebGL por software (SwiftShader) e ignora memória e núcleos, sem gravar nada. Fora desses endereços o parâmetro não tem efeito.

### 24.4 A história da página inicial

A cena acompanha a rolagem por um valor contínuo entre os cinco capítulos, calculado pela posição de cada janela na tela, com patamar suavizado no meio de cada capítulo:

1. **Churrasco** (primeira dobra): churrasqueira com carvão aceso, brasas subindo, fumaça e espetos. O número de espetos acompanha a carne da folha (um a cada 0,75 kg, de 2 a 8) e o calor das brasas acompanha o carvão calculado. A churrasqueira gira com arrasto (mouse ou dedo, eixo horizontal; a rolagem vertical continua livre).
2. **Ingredientes** (cardápio): os espetos saem da grelha e se alinham em leque, ao lado de saco de carvão, refrigerante, água, long neck, lata e gelo.
3. **Planejamento** (como funciona): pratos em roda, um por pessoa até 40, e quatro blocos de volume (carne, bebidas, carvão e gelo) proporcionais aos totais da folha.
4. **Lista de compras**: carrinho com os itens.
5. **Estabelecimentos** (para negócios): fachada de loja com toldo, carrinho e pinos de mapa.

Os números da cena vêm de `ChurrasPlanContaHome`, publicado por `home-unificado.js` com o resultado do cálculo que já existia; a cena não calcula quantidades. Toda quantidade continua escrita na folha. A cena é decorativa para leitores de tela (`aria-hidden`), desenha só quando alguma janela está na tela e para ao sair da página.

### 24.5 Tema Hybrid e movimento

- Tokens novos em `css/ds.css`, com par no tema escuro: `--brasa-brilho`, `--luz-quente` e `--luz-hover` (luz, nunca texto nem controle), `--volume-carvao`, `--volume-gelo` e `--volume-sombra` (antes fixos no volume isométrico e agora lidos também pela cena 3D), `--icone-select` e `--marca-feito` (ícones dos campos que mudam de traço com o tema); curva `--ease-mola`; durações `--t-revelar` (720 ms) e `--t-tema` (560 ms).
- Tema escuro em dois blocos com os mesmos valores: `:root[data-tema="escuro"]` (escolha da pessoa) e `@media (prefers-color-scheme: dark) { :root:not([data-tema]) }` (sem JavaScript). `scripts/test_tema.mjs` compara os dois.
- Movimento intenso (páginas públicas): blocos entram ao rolar (opacidade e 28 px, escalonados por 80 ms), só os que começam fora da tela, e o foco do teclado revela na hora; título da home com palavras subindo e saindo do desfoque (sem esconder o texto, para não atrasar o LCP); cartões da home com luz quente que segue o mouse e inclinação até 4°; botões primários grandes atraídos até 6 px; o total "R$ 412,80" conta ao aparecer e termina no texto original. Contextual (planejador e resultado): só revelação curta de 12 px. Discreto (conta, painéis, login, pagamento): nada além das transições de interface.
- Entre páginas, View Transition de documento com o cabeçalho fixo; troca de tema com revelação circular a partir do botão. Tudo some com efeitos reduzidos.
- Efeitos reduzidos (escolha em Aparência ou movimento reduzido do sistema) também valem para o que é animado por script: os volumes isométricos (`js/volume.js`) são desenhados direto no valor final e o índice de seções (`js/ui.js`) rola sem suavização. `scripts/test_tema.mjs` recusa script que consulte `prefers-reduced-motion` sem olhar `data-efeitos`.

### 24.6 Desempenho

Laboratório local, Chromium do Playwright, 390 × 844, CPU 4× mais lenta, rede de 1,6 Mbit/s, sem cache (mesmo roteiro da linha de base da fase P0):

| Página | Antes (P0) | Depois |
|---|---|---|
| `index.html` | 207 KB, LCP 644 ms, CLS 0, TBT 237 ms | LCP 484 ms, CLS 0; com efeitos reduzidos, TBT 83 ms |
| `planejamento.html` | LCP abaixo de 0,7 s | LCP 472 ms, CLS 0,0002, TBT 41 ms |
| `login.html` | LCP abaixo de 0,7 s | LCP 408 ms, CLS 0, TBT 0 ms |

O 3D começa depois do evento `load`, quando o navegador fica ocioso, e não entra no LCP. Custo medido nessa CPU: cerca de 110 a 270 ms para avaliar o Three.js e três tarefas de 159, 52 e 97 ms para montar a cena, cedendo a vez ao navegador entre as etapas. O primeiro quadro no SwiftShader (WebGL por software do ambiente de teste) levou 1,1 s; esse número não representa um aparelho com GPU, que compila os shaders em paralelo (`KHR_parallel_shader_compile`) antes do primeiro quadro. Os quadros seguintes ficaram abaixo de 50 ms mesmo no SwiftShader. Peso extra na home com 3D: cerca de 157 KB (Three.js com gzip) mais 144 KB do primeiro kit; o segundo kit (108 KB) só baixa na rolagem. Pastas versionadas ficam em cache por um ano.

### 24.7 Comprovação (17/12/2026, local)

- Checks do job "Frontend static checks": sintaxe de todo `FrontEnd/js` e do `sw.js`, os nove testes `.mjs` existentes, `validate_frontend.py` (36 HTML) e os dois novos: `test_tema.mjs` (tokens do escuro iguais nos dois blocos; `tema.js` no `<head>` antes do CSS em 36 páginas; cenários de tema, efeitos, sonda, recusa guardada, teste local forçado e nível 3D) e `test_palco_3d.mjs` (recorte do Three.js igual à lista; imports só relativos e só de nomes do recorte; 21 modelos pedidos pela cena existem nos kits; GLB sem extensões que exigem WASM; SW, Vercel e Nginx com cache imutável; CSP sem WASM). Os testes foram conferidos quebrando de propósito um modelo, um nome do recorte e um token.
- `npm run verificar` em `scripts/3d`: recorte e GLB refeitos e idênticos ao repositório.
- Backend: `pytest tests`, 242 aprovados (sem mudança no backend). `validate_schema.py` OK.
- E2E: `pytest e2e`, 14 aprovados, com PostgreSQL 16 local migrado pelo Alembic e o frontend servido com a CSP da Vercel.
- Navegador (Chromium com SwiftShader): os cinco capítulos em 1440 × 900 claro e escuro, 390 × 844 claro e escuro e 320 × 700 claro, sem rolagem horizontal; a 1440 × 900 a folha inteira, com o botão, fica na primeira tela; sem 3D (movimento reduzido, efeitos desligados, sonda recusada, renderizador recusado, recusa guardada) o layout é o anterior e o CLS medido foi 0; botão Aparência por teclado (Enter abre, Espaço escolhe, Esc fecha e devolve o foco) nos três tipos de cabeçalho.
- axe-core 4 (WCAG 2.1 A/AA e boas práticas) em `index.html`, `planejamento.html`, `login.html` e `planos.html`, claro e escuro, com o 3D ligado: nenhuma violação.

### 24.8 Pendências e riscos

- **Não visto em aparelho real com GPU**: desempenho, aquecimento e bateria em celular Android e iPhone, e o 3D no Safari e no Firefox. Recomendado antes do merge: abrir a prévia da Vercel num celular intermediário e num iPhone.
- No celular, a janela da churrasqueira (200 a 260 px) fica entre a frase e a folha, e o botão "Planejar para N pessoas" sai da primeira tela de 390 × 844. Sem 3D, continua como antes.
- O renderizador que falha depois de uma sonda bem-sucedida tira as janelas já com a página aberta (um salto de layout, uma vez por aparelho). Não foi reproduzido com GPU real.
- Fases seguintes do pedido, em PRs próprias: P5 (planejador), P6 (resultado e lista de compras), P7 (estabelecimentos e parceiros), P8 (conta, assinatura e profissional) e P9 (otimização e homologação).

## 25. Frontend: objetos reais no 3D, página inicial ligada à cena e fonte única (17/12/2026)

**Estado:** EM PRODUÇÃO desde 17/12/2026 (PR #69, squash `4a47432`; ajuste dos pratos no PR #70, `4d834bd`). Validado localmente conforme 25.6 e conferido no ar (seção 26). Pedido do Arthur: trocar os desenhos do 3D por objetos reais (carne, carrinho, churrasqueira; só a loja do último capítulo pode continuar desenhada), fazer o conteúdo da página inicial interagir com o 3D e deixar uma só fonte no site. Nada muda em API, rotas, schema, cálculos, autenticação, Stripe, PWA ou telemetria.

### 25.1 Modelos reais

- **Origem:** escaneamentos e modelagens de objetos de verdade publicados no Sketchfab sob **CC BY 4.0**, baixados do espelho do conjunto Objaverse no Hugging Face (`allenai/objaverse`). O manifesto `scripts/3d/modelos-reais.json` guarda, por modelo, o `uid`, o arquivo, o SHA-256 da fonte, título, autor, link e os ajustes. A atribuição exigida pela licença está em `creditos-3d.html`, com link no rodapé da home ("Créditos dos modelos 3D").
- **Doze modelos:** churrasqueira (Grill, TatariN_174; tambor escurecido por tinta `#5c5652`), carvão (Coal, EDUROCK), bife (Cote de boeuf, alban; ganha cor de selado na grelha), linguiça (Kielbasa Sausage, mingu3307), caixa térmica (Esky Cooler, rileylane), lata (Generic Beverage Can, CGoutset; rótulo trocado por pintura lisa, sem marca), bifes no papel (Eataly steak, alban), picanha (Picanha, ceroeurosproducciones), pão (Hotdog lowpoly 3D scan, Xeverian; virado para esconder o corte), prato (Salad plate, alban), saco de carvão (Brown Paper Bag Standing, jimmygunawan; recortado) e carrinho (Shopping Trolley, MehraN).
- **Continuam desenhados:** a loja e os pinos do mapa (copiados do kit `v1`, como o Arthur permitiu), os cubos de gelo (`BoxGeometry`; o recorte do Three.js não tem `MeshPhysicalMaterial` para gelo realista) e as miniaturas da folha de contas (`js/volume.js`, SVG isométrico, não fazem parte do palco). A página de créditos diz isso.
- **Preparo** (`scripts/3d/preparar-reais.mjs`, `npm run reais`): baixa para `scripts/3d/.fontes/` (fora do Git) conferindo o SHA-256; recorta o que não é o objeto; reduz a malha (meshoptimizer 1.3.0); recalcula normais; põe em metros, centrado e com a base em y = 0; regrava as texturas em WebP (sharp 0.35.6) só com os mapas que aparecem; quantiza (`KHR_mesh_quantization`); junta em kits (gltf-transform 4.5.1). A saída é determinística: `node preparar-reais.mjs --verificar` refaz os kits na memória e compara byte a byte com o repositório. Esse modo precisa das fontes baixadas e por isso não roda no CI; o CI segue com `npm run verificar` (recorte do Three.js e kit `v1`) e `test_palco_3d.mjs`.
- **Texturas em arquivo separado:** o GLB aponta para `churrasco-N.webp` e `mercado-N.webp` ao lado dele. Embutidas, o GLTFLoader as abriria por endereço `blob:` com `fetch`, e a CSP (`connect-src`) não permite `blob:`; a CSP não foi alterada. Sem Draco, Meshopt e KTX2, pelo mesmo motivo da seção 24 (WASM).
- **Kits `assets/3d/v2/`:** `churrasco.glb` (269 KB, 11.533 triângulos, 19 texturas com 218 KB), carregado com a página; `mercado.glb` (332 KB, 16.356 triângulos, 7 texturas com 132 KB), carregado na rolagem. Total 952 KB, contra 252 KB dos kits `v1` sem textura. O 3D continua começando depois do `load`, só em aparelho que recebe 3D (24.3), e a pasta versionada fica em cache por um ano. A pasta `v1` continua no repositório porque é a entrada da loja e do pino e é conferida por `npm run verificar`; a home não a carrega mais.
- `js/3d/carregador.js` exige a versão no caminho do kit (`v2/churrasco.glb`). `sw.js` v9.1.0; `vercel.json` e `nginx.conf` dão `Content-Type: model/gltf-binary` só aos `.glb` (as texturas saem como `image/webp`).

### 25.2 Página inicial ligada à cena

- 23 elementos de `index.html` levam `data-palco-alvo` (linhas da folha, cartões do cardápio, passos de "como funciona", itens da lista, cartões de público e links): `carne`, `linguica`, `pao`, `picanha`, `bebidas`, `gelo`, `carvao`, `fogo`, `pratos`, `carrinho`, `loja` ou `tudo`.
- **Texto para cena:** ponteiro, toque ou foco de teclado visível num desses elementos destaca os objetos do mesmo nome no capítulo do elemento: sobem de leve, a câmera se aproxima um pouco e o material ganha brilho quente na cor do acento (emissão de 24%); com `fogo`, a brasa aviva. Recipientes (churrasqueira, caixa térmica, brasas) só brilham, não se movem. `tudo` dura no máximo 1,6 s. O foco por clique de mouse não dispara o destaque.
- **Cena para texto:** apontar ou tocar um objeto marca com `palco-ligado` as linhas do texto que falam dele (fundo `--luz-hover`; no cartão de público, contorno interno de 1 px no acento). Quando objetos se sobrepõem, vence o de menor raio projetado na tela.
- Objetos de um kit que chega com a pessoa já no capítulo crescem a partir de zero em vez de surgirem de repente.
- A cena continua decorativa (`aria-hidden`), só lê os números da folha (`churrasplan:conta`) e não calcula nada. Todo conteúdo, rótulo e ação seguem no HTML; sem 3D, os atributos não têm efeito.

### 25.3 Fonte única: Archivo

- Escolhida pelo Arthur em 17/12/2026, entre Archivo, Inter e Bricolage Grotesque.
- **Archivo variável** (SIL OFL 1.1, `fonts/Archivo-LICENSE.txt`), subconjunto latino do pacote `@fontsource-variable/archivo` 5.3.1, com os eixos limitados por `fontTools.varLib.instancer` a peso 400–800 e largura 100–125%: `fonts/archivo-var.woff2`, 59.040 bytes (as duas fontes anteriores somavam cerca de 129 KB). Substitui Newsreader e Inter, removidas junto com as licenças.
- Tokens em `ds.css`: `--font-sans` é Archivo; `--font-display` e `--font-mono` apontam para ela; `--largura-titulo: 112.5%`. Títulos h1 a h3 em 700 com essa largura; h4 em 600 na largura normal; números tabulares onde há quantidade, preço ou código. `--tipo-display` passa a 2.625rem no celular e 4rem a partir de 768 px; o título do herói fica em `min(display, 10vw)` e 15ch para seguir em duas linhas de 320 a 1440 px, e no desktop com o palco usa `clamp(2.625rem, 4.5vw, 4rem)`. O título das páginas de login e cadastro usa `clamp(2.25rem, 1.2rem + 2.8vw, 3.25rem)` e 17ch.
- **Faces de reserva** (`Archivo Fallback`, métricas medidas contra Liberation Sans sobre o texto real do site): Arial para peso até 549 e largura até 105% (`size-adjust` 97,2%), Arial Bold para peso 550 a 900 na mesma largura (93,8%) e Arial Bold para largura acima de 105% (112,4%). A fonte não é pré-carregada; a troca não muda a quebra das linhas (25.6).
- `.github/workflows/ci.yml` passa a pedir `/fonts/archivo-var.woff2` na checagem de cabeçalhos do Nginx. `DESIGN.md`, `.impeccable/design.json` e o resumo da home em `.impeccable/surfaces/` foram atualizados.
- Os caracteres "≈" e "→" não existem na Archivo; aparecem só em textos montados por script (`carnes.js`, `bebidas.js`, `onde-comprar.js`, `resultado.js`) e saem na fonte do sistema.

### 25.4 Arquivos

| Arquivo | Mudança |
|---|---|
| `scripts/3d/modelos-reais.json`, `preparar-reais.mjs`, `package.json` | manifesto, preparo dos kits reais e `npm run reais`; dependências de build novas (gltf-transform, meshoptimizer, sharp), fora do deploy |
| `FrontEnd/assets/3d/v2/` | kits e texturas gerados |
| `FrontEnd/js/3d/cenas/home.js`, `carregador.js` | cena com os modelos reais, ligação texto e cena nos dois sentidos, brilho de destaque e entrada dos objetos que chegam tarde |
| `FrontEnd/index.html`, `css/pages/home.css` | alvos `data-palco-alvo`, estilo `palco-ligado`, link para os créditos e tamanhos do título |
| `FrontEnd/creditos-3d.html` | nova: atribuição CC BY 4.0 de cada modelo e o que foi alterado |
| `FrontEnd/css/ds.css`, `css/pages/account.css`, `css/pages/workspace.css`, `fonts/` | Archivo como família única |
| `FrontEnd/sw.js`, `vercel.json`, `nginx.conf` | v9.1.0, pré-carga da Archivo, tipos de `.glb` e `.webp` em `/assets/3d/` |
| `scripts/test_palco_3d.mjs` | confere kits `v2` contra o manifesto, extensões sem WASM, texturas externas existentes e sem sobra, orçamento (560 KB por GLB, 300 KB de texturas por kit, 1.400 KB no total), créditos de cada modelo e link na home, cache e tipos |
| `.github/workflows/ci.yml`, `README.md`, `DESIGN.md`, `FrontEnd/vendor/README.md`, `.gitignore` | referências à fonte e aos kits; `.fontes/` fora do Git |

### 25.5 Revisão de design

Os revisores de acabamento e de movimento do plugin impeccable apontaram: destaque fraco demais, churrasqueira se mexendo junto com as carnes, foco por clique disparando o destaque, objetos atravessando o cesto do carrinho, pão mostrando o corte de cachorro-quente e o título quebrando em três linhas a 360 px. Tudo isso foi corrigido. Ficaram como estão, por decisão: as miniaturas desenhadas da folha (são o diagrama do volume, não objetos), os pratos do escaneamento "Salad plate" (folhas verdes no prato), o gelo desenhado e o logotipo (imagem com outra letra, que só muda com um logotipo novo).

### 25.6 Comprovação (17/12/2026, local)

- `node scripts/test_palco_3d.mjs`: "20 modelos em 2 kits (952 KB com texturas), créditos, cache e CSP: OK". Conferido quebrando de propósito o nome de um modelo e o autor de um crédito. `test_tema.mjs` (37 páginas), os demais `scripts/test_*.mjs` e `validate_frontend.py` (37 HTML): OK. `npm run verificar` e `node preparar-reais.mjs --verificar`: kits idênticos.
- E2E: `pytest e2e`, 14 aprovados (PostgreSQL 16 local com Alembic, frontend com a CSP da Vercel).
- axe-core 4 (WCAG 2.1 A/AA e boas práticas), claro e escuro, com o 3D ligado: `index.html`, `creditos-3d.html`, `login.html` e `planejamento.html`, nenhuma violação.
- Troca de fonte com a Archivo atrasada 1,2 s (CLS só da troca): `index` 0,0004 (390 px) e 0,0034 (1440 px); `login` 0 e 0,0255; `planejamento` 0,0001 e 0,0173; `planos` 0,0002 e 0,0524 (metade dos deslocamentos é anterior à fonte); `parceiros` e `guias` abaixo de 0,002.
- Laboratório 390 × 844, CPU 4× mais lenta: `index.html` 164 KB transferidos (58 KB de fonte) contra 230 KB (129 KB de fonte) antes, LCP 668 ms, CLS 0,0004; `planejamento.html` 145 KB contra 217 KB, LCP 460 ms; `login.html` 134 KB contra 206 KB, LCP 432 ms.
- Navegador (Chromium com SwiftShader): os cinco capítulos em 1440 × 900 e 390 × 844, claro e escuro; título do herói em duas linhas a 320, 360, 375, 390, 414, 768, 1024 e 1440 px; destaque nos dois sentidos conferido em capturas.

### 25.7 Pendências e riscos

- **Peso do 3D:** a home com 3D baixa cerca de 487 KB de modelos e texturas no primeiro kit (antes 144 KB) e mais 464 KB na rolagem. Não entra no LCP, mas pesa em rede móvel lenta; não foi medido em aparelho real.
- **Quadro em renderização por software:** no SwiftShader com CPU 4× mais lenta, o quadro médio ficou em cerca de 52 ms (antes, abaixo de 50 ms), quase todo no desenho nativo. Não representa aparelho com GPU, que ainda não foi testado (mesma pendência de 24.8).
- Erro de console já existente em produção: no redirecionamento de `minha-conta.html` para `login.html` sem sessão, o Chrome às vezes registra "Transition was aborted because of invalid state" (View Transition entre documentos). Sem efeito visível; uma tentativa de correção em `tema.js` não reduziu o erro e foi desfeita.

## 26. Frontend: revisão no ar do design 3D e da fonte única (17/12/2026)

**Estado:** EM PRODUÇÃO desde 17/12/2026 (PR #71, squash `91a841e`, merge com o OK do Arthur); TESTADO localmente conforme 26.4 e conferido no ar depois do merge. Pedido do Arthur: colocar o resultado no ar e verificar fluidez, encaixe dos textos, posição e funcionamento de tudo, usando plugins e skills. Nada muda em API, rotas, schema, cálculos, autenticação, Stripe, PWA ou telemetria.

### 26.1 Revisão no ar

- As 37 páginas de `churrasplan.vercel.app` em 320 × 700 (claro), 390 × 844 (escuro), 1024 × 768 (claro) e 1440 × 900 (escuro), com consentimento de análise recusado para não enviar telemetria: nenhuma rolagem lateral, nenhuma imagem quebrada, 5.825 elementos de texto todos em Archivo, redirecionamentos sem sessão como esperado.
- O alerta de contraste do axe em `.benefit p` (index, 320 e 1024 px) era a medição no meio da animação de revelação: depois de a revelação terminar, axe (WCAG 2.0, 2.1 e 2.2 A/AA) não acha violação no index em 320 e 1024 px, claro e escuro.
- Alvos de toque: nenhum alvo abaixo de 24 × 24 px sem o espaçamento exigido pelo WCAG 2.2 (2.5.8) em index, login, cadastro, planejamento, planos e onde-comprar (390 px).

### 26.2 Textos que não cabiam

- **Cabeçalho das páginas de conta** (`login`, `cadastro`, `preferencias`, `verificar-email`, `recuperar-senha`, `redefinir-senha`): "Voltar ao site" e "Voltar ao login" quebravam em duas linhas de 360 a 414 px e em três a 320 px, saindo da tela. Até 480 px a marca usa o tamanho do cabeçalho do app e o logotipo encolhe com a tela (`clamp(96px, 30vw - 12px, 118px)`); o link fica em uma linha. Abaixo de 360 px a marca fica só no ícone (o link continua com o nome acessível "ChurrasPlan, página inicial"). `css/pages/account.css`.
- **Cabeçalho do app** (planejador e conta): a 320 px quebrava em duas linhas (86 px). Mesma regra do logotipo; o nome na conta corta com reticências a partir de 8 caracteres até 480 px. `css/ds.css`.
- **Marca em todo o site:** com `picture { display: contents }`, o `<source>` do logotipo escuro virava um item flexível vazio e somava outro intervalo, deixando ícone e logotipo a 20 px em vez dos 10 px do token. `.brand-lockup source { display: none }`; a troca do logotipo claro e escuro continua funcionando.
- **Etapas do planejador:** a 320 px o nome da etapa atual saía "Planejame…". A etapa atual ganha mais espaço no celular (`flex-grow` 3.4).
- **Barra de ações do planejador:** "Voltar ao início" fica em uma linha; quando falta espaço (320 px), quem quebra é o botão principal, em duas linhas equilibradas.
- **Resultado:** a 320 px "R$ 25,22" quebrava no meio do valor. O número do resumo encolhe com a tela abaixo de 395 px; até "R$ 125,50" cabe em uma linha de 320 a 1280 px.

### 26.3 Fluidez da home

- Medido no Chromium com SwiftShader (sem GPU; serve para achar causa, não para medir quadros de aparelho): a cada vez que a churrasqueira saía ou voltava, `luzes.brasa.visible` mudava o número de luzes da cena e o three.js recompilava o shader de todo material na tela. Foram 29 compilações durante uma rolagem completa, com travadas de 200 a 590 ms. A luz da brasa agora fica sempre na cena e apaga pela intensidade, que já ia a 0 sem fogo (`js/3d/cenas/home.js`). Depois: 14 compilações e a maior travada, 586 ms, sumiu.
- As compilações que restam vêm de duas fontes: o material de profundidade da sombra, compilado no primeiro quadro com sombra (2 vezes), e a redução de qualidade do motor, que desliga as sombras quando o quadro passa de 25 ms (sempre no SwiftShader). Ao desligar as sombras, o motor agora já pede a compilação de todos os materiais pela `compileAsync` quando o navegador tem `KHR_parallel_shader_compile`, em vez de compilar um por um quando cada capítulo aparece (`js/3d/motor.js`). O SwiftShader não tem essa extensão; o caminho foi exercitado simulando a extensão: as compilações passaram a sair juntas no momento da redução, sem erro.
- Na rolagem: 1,8 ms de JavaScript, 0,03 ms de layout e 0,07 ms de estilo por quadro (antes do PR #69: 1,7 ms; 0,03; 0,10). CLS na carga e na rolagem da home: 0,003 (antes do PR #69: 0,074).
- Efeitos do ponteiro (luz e inclinação dos cartões) custam cerca de 1 ms de estilo por movimento; tornar as variáveis não herdadas (`@property`) não mudou a medida, então ficaram como estão.

### 26.4 Comprovação (17/12/2026, local)

- E2E: `pytest e2e`, 14 aprovados (PostgreSQL 16 local com Alembic, ambiente do job de E2E do CI).
- `node --check` em `FrontEnd/js` e `sw.js`, os 11 `scripts/test_*.mjs` do CI, `validate_frontend.py` (37 HTML) e `npm run verificar` em `scripts/3d`: OK.
- Fluxo completo com conta de teste local: cadastro, planejamento, carnes, bebidas, extras e resultado salvos na conta; `minha-conta`, `onde-comprar` e `resultado` em 390 e 320 px sem rolagem lateral nem texto cortado.
- Cabeçalhos em uma linha (64 px) de 320 a 414 px em `login` e `planejamento`; nome da etapa inteiro de 320 a 414 px.
- Detector do impeccable em index, login, planejamento, carnes e planos (1280 e 390 px): só "paleta creme" (a paleta Brasa definida no `DESIGN.md`) e "uma coluna passa da dobra" no planejador (formulário com coluna lateral curta, padrão de formulário). Nenhuma mudança por esses dois.

### 26.5 Pendências

- Não testado em celular real nem em Safari ou Firefox; o custo de quadro com GPU real continua sem medida.
- Abas da área logada (`app-nav`) rolam para o lado no celular e cortam o último nome na borda; é o sinal de que há mais abas. Mantido.
- O erro "Transition was aborted because of invalid state" no redirecionamento sem sessão (25.7) continua; sem efeito visível.

## 27. Frontend: 3D da home melhorado a partir do PC do Arthur (18/12/2026)

**Estado:** EM PRODUÇÃO desde 18/12/2026 (PR #72, squash `132ea28`, merge com o OK do Arthur); TESTADO localmente conforme 27.4 e conferido no ar depois do merge. Pedido do Arthur: "acesse o claude in chrome e faça todos os 3D do site melhorados". Nada muda em API, rotas, schema, cálculos, autenticação, Stripe, PWA, CSP ou telemetria; as quantidades da cena continuam vindo da folha de contas.

### 27.1 O que se viu no Chrome do Arthur

- Placa de vídeo Intel UHD Graphics 600 (Direct3D 11), 2 núcleos, 8 GB, tela 1508 × 668 com densidade 0,9. Com 2 núcleos o aparelho fica no nível "médio" do palco (sem mapa de sombras).
- O 3D funcionava, mas só apareceu uns 4 minutos depois de abrir a página: o palco esperava o evento `load`, e o `load` esperou o script de estatísticas da Vercel (`/_vercel/insights/script.js`), que levou 131 s para responder nessa visita. A aba aberta pela extensão ficava atrás das janelas do Arthur, e o Chrome limitava a animação a 1 quadro por segundo; por isso a fluidez real não foi medida.

### 27.2 Mudanças

- **Início do palco** (`js/core/movimento.js`): continua esperando o `load` para não disputar banda com o texto, mas no máximo 2,5 s; o que vier primeiro inicia a cena, uma vez só. Com o script de estatísticas preso por 30 s num teste local, o palco ficou pronto em 3,0 a 3,1 s (antes, 30,6 s).
- **Tábua de ripas no capítulo do cardápio:** antes as carnes, o pão, as latas, o gelo e o carvão flutuavam sobre o nada. Agora pousam numa tábua de madeira de 94 × 68 cm (ripas coladas com tons diferentes, veio e poros), que recebe as sombras deles no nível alto. Os objetos foram rearrumados para caber todos na tábua e deixaram de subir e descer no ar; mantêm só um giro lento.
- **Sombras de contato no nível médio:** sem mapa de sombras (celulares, PCs de 2 núcleos, ou depois de o motor reduzir a qualidade), cada objeto pousado na tábua ganha uma mancha suave no tampo, desenhada numa única chamada (`InstancedMesh`).
- **Pratos de cerâmica:** o escaneamento de prato de salada (folhas verdes) deu lugar a um prato raso de louça branca, com fundo um tom abaixo e filete terracota na aba. Sem o filete, o prato sumia no fundo creme do tema claro. 1.216 triângulos por prato (o anterior tinha 1.163). No tema claro a luz de tarde estourava a louça e o prato virava um disco chapado; ali o material escurece o esmalte para 78% (`aplicarTema` em `home.js`), o que devolve a cova e a aba. No escuro o esmalte fica como modelado.
- **Gelo:** o cubo de arestas vivas (`BoxGeometry`) virou um cubo com quinas gastas e levemente derretido, translúcido e azulado (opacidade 0,5, sem gravar profundidade), que deixa ver a madeira por trás.
- **Créditos:** o "Salad plate" saiu de `creditos-3d.html`, porque não é mais usado; a página diz que a tábua, os pratos e o gelo foram modelados no Blender pelo ChurrasPlan.

### 27.3 Como os modelos são feitos

- `scripts/3d/blender/modelar.py` gera `tabua.glb`, `prato.glb` e `gelo.glb` com o Blender 5.3.1 sem janela (pacote `bpy` oficial do PyPI, Python 3.13). A madeira é calculada por texturas procedurais e assada pelo Cycles numa imagem de 1024 px; o prato é um perfil girado com UV radial; o gelo é um cubo com quinas chanfradas pelo `bmesh`. Duas execuções seguidas geram arquivos idênticos.
- Os `.glb` gerados ficam versionados ao lado do script. A nova seção `blender` de `modelos-reais.json` guarda o SHA-256 de cada um, e `preparar-reais.mjs` os trata como os modelos baixados (escala, texturas WebP, quantização). `node preparar-reais.mjs --verificar` refaz os kits byte a byte.
- Kits na pasta nova `FrontEnd/assets/3d/v3/`: `churrasco.glb` ganhou o gelo (272 KB de geometria e 218 KB de texturas); `mercado.glb` ganhou a tábua e o novo prato (335 KB e 136 KB). Total de 961 KB, abaixo do limite de 1.400 KB do teste.
- **Por que `v3` e não regravar `v2`:** `/assets/3d/` sai com cache imutável de um ano (`vercel.json`) e o service worker serve as pastas `v<n>` do cache sem perguntar à rede. Um `churrasco.glb` novo no mesmo endereço não chegaria a quem já visitou o site, e o `home.js` novo pediria o gelo e a tábua a um kit antigo, sem eles: o 3D falharia para essas pessoas. `preparar-reais.mjs` agora se recusa a regravar um kit existente com outro conteúdo e diz para mudar a versão. A pasta `v2` continua publicada, sem uso pelo código atual, para páginas antigas ainda abertas; pode sair num PR futuro.

### 27.4 Comprovação (18/12/2026, local)

- Os 11 `scripts/test_*.mjs`, `node --check` e `npm run verificar` em `scripts/3d`: OK. `preparar-reais.mjs --verificar`: os dois kits batem byte a byte.
- Fotos de cada capítulo em 1440 × 900 (claro e escuro), 390 × 844 (escuro) e 1440 × 900 com 2 núcleos simulados (nível médio, como o PC do Arthur): sem erro de console. A foto do celular achou um erro nas manchas de contato, que foi corrigido antes do commit.
- Rolagem completa da home no SwiftShader, mesmo roteiro antes e depois: mesma mediana de quadro (33,4 ms, limite do software) e mesmo p95; JavaScript por quadro de 1,08 para 1,16 ms.

### 27.5 Pendências

- A fluidez com GPU real continua sem medida: no PC do Arthur, a aba precisa estar na frente.
- Os diagramas de volume (`js/volume.js`, SVG da folha de contas e do resultado) não mudaram: são a assinatura de dados do design, não objetos da cena.

## 28. Frontend: cartão das peças 3D, escala de 90%, marca d'água e GitHub no rodapé (18/12/2026)

**Estado:** EM PRODUÇÃO desde 18/12/2026 (PR #73, commit `e2817af`); TESTADO localmente conforme 28.6. Pedido do Arthur (18/12/2026, com três prints): cartões pequenos ao passar o mouse ou clicar nas peças de churrasco do 3D com o que está na folha de contas; o site com cara de zoom de 90% por padrão; uma marca d'água com carnes, o nome e o ícone do ChurrasPlan, facas e acessórios de churrasco no fundo do sistema todo; e botões para o GitHub dele e o repositório do projeto no fim da página. Nada muda em API, rotas, schema, cálculos, autenticação, Stripe, CSP ou telemetria.

### 28.1 Cartão das peças 3D

- `js/3d/cenas/home.js`: apontar (mouse) ou tocar carne, bebidas, carvão ou gelo na cena da primeira dobra abre um cartão `div.palco-cartao` com a miniatura do volume, o nome, o total e a regra da linha correspondente da folha (`.conta-linhas [data-palco-alvo]`). O texto é copiado da folha, nunca recalculado: o motor de cálculo continua sendo a única fonte, e o cartão se atualiza 240 ms depois de cada mudança da folha (`churrasplan:conta`).
- Posição: o cartão segue a peça a cada quadro (esfera do objeto projetada pela câmera), fica centrado acima dela, vai para baixo quando encostaria no cabeçalho e nunca sai da janela. Estilos em `css/pages/home.css` (superfície elevada, contorno, sombra, seta de 10 px, entrada por opacidade e escala).
- Acessibilidade: o cartão é `aria-hidden` e não recebe clique; a informação já está escrita na folha, que continua sendo o caminho para leitor de tela e teclado.
- Correção encontrada no caminho: no celular, tocar numa peça não destacava nada. O navegador dispara `pointerleave` logo depois do `pointerup` no toque, e o palco apagava o ponteiro antes do quadro seguinte. Agora só o mouse limpa o ponteiro ao sair da janela; o toque some sozinho depois de 3,2 s.

### 28.2 Escala de 90% no computador

- `js/core/tema.js` testa, antes da primeira pintura, se o navegador segue o `zoom` padronizado do CSS (medidas de `getBoundingClientRect` já escaladas) e marca `<html data-escala="90">`; onde não segue, marca `100` e nada muda.
- `css/ds.css`: a partir de 1024 px, com mouse (`hover: hover` e `pointer: fine`), os filhos diretos do body recebem `zoom: 0.9` e `--escala-site` vale 0,9. Ficam de fora o palco 3D (o canvas continua medindo a janela inteira) e o cartão das peças (posicionado em pixels da tela, aplica a escala no próprio texto). `scroll-padding-top` acompanha a escala.
- Celular e tablet continuam a 100%. O zoom do navegador da pessoa continua valendo por cima: quem já usava 90% no Chrome passa a ver 81% e pode voltar o Chrome para 100%.

### 28.3 Marca d'água

- `scripts/marca-dagua/gerar.py` desenha `FrontEnd/assets/marca-dagua.svg` (ladrilho de 720 px, 23 KB): bife, picanha, linguiça, coxa, costela, espeto, faca, garfo trinchante, pegador, grelha, tábua, carvão, chama, o ícone do ChurrasPlan e o nome escrito em Archivo 700 convertido em contorno pelo fontTools (uma imagem SVG não usa as fontes da página). A saída é determinística, e nenhum traço encosta na borda do ladrilho.
- `css/ds.css`: `body::before` fixo, `z-index: -2`, sem clique, com a cor do texto do tema a 5% e o SVG como máscara repetida (480 a 720 px conforme a largura). O fundo do `body` passou a ser transparente porque o `html` já pinta a mesma cor; a regra que fazia isso só na home com 3D saiu. Escondida na impressão e em cores forçadas. `sw.js` (v9.2.0) guarda o SVG para uso sem rede.
- Contraste: sobre um traço, o texto secundário cai de 5,8:1 para 5,3:1 no claro e de 9,9:1 para 8,9:1 no escuro; o acento em texto fica em 4,8:1 e 5,2:1.

### 28.4 GitHub no rodapé

- Dois botões secundários pequenos abaixo da descrição do rodapé: "GitHub do Arthur" (https://github.com/ArthurHenrique-eng) e "Projeto no GitHub" (https://github.com/ArthurHenrique-eng/ChurrasPlan), com a marca do GitHub (Octicons, MIT) como máscara em `currentColor`. Abrem na mesma aba. No toque sobem para 44 px.
- Estão nas 8 páginas com o rodapé completo (`index`, `planos`, `parceiros`, `privacidade`, `termos`, `cookies`, `creditos-3d`, `404`) e nos 9 guias, que vêm de `scripts/build_seo.py` (o gerador foi alterado e os guias, gerados de novo; a saída só muda no rodapé).

### 28.5 Arquivos

`FrontEnd/js/core/tema.js`, `FrontEnd/js/3d/cenas/home.js`, `FrontEnd/css/ds.css`, `FrontEnd/css/pages/home.css`, `FrontEnd/assets/marca-dagua.svg` (novo), `FrontEnd/sw.js`, os 8 HTML do rodapé completo, `FrontEnd/guias/*.html`, `scripts/build_seo.py`, `scripts/marca-dagua/gerar.py` (novo), `DESIGN.md` e esta seção.

### 28.6 Comprovação (18/12/2026, local)

- Os 11 `scripts/test_*.mjs`, `scripts/validate_frontend.py` (37 HTML), `node --check` nos scripts alterados, `npm run verificar` em `scripts/3d`, `ruff` (E9, F63, F7, F82) no gerador e `build_seo.py`: OK. Rodar `gerar.py` de novo gera o mesmo arquivo byte a byte.
- E2E (Playwright, PostgreSQL 16 local com Alembic, janela de 1440 × 1000, portanto com a escala de 90%): 14 de 14.
- axe-core (WCAG 2 A/AA, 2.1 AA e boas práticas) em `index`, `planos`, `creditos-3d`, `login`, `planejamento`, `guias/index` e `404`, claro e escuro: 0 violações.
- Fotos de cada capítulo da home em 1366 × 641 (claro e escuro) e 390 × 844 (escuro), e de `planos`, `planejamento`, `login` e `privacidade`: sem erro de console, sem rolagem horizontal em 320, 390 e 1366 px. Cartões: varredura com mouse a 1366 achou os quatro (carvão, carne, bebidas, gelo) no lugar certo; toque a 390 também, e o cartão some depois de 3,2 s.
- Chromium com SwiftShader; não foi medido em GPU real, Safari ou Firefox. Onde o `zoom` padronizado não existe (WebKit antigo), a escala fica em 100%.

### 28.7 Pendências

- Conferir a escala e a marca d'água no Chrome do Arthur com o zoom do navegador de volta em 100%.
- Safari e Firefox: o `zoom` do CSS é recente nesses navegadores; o teste do `tema.js` só liga a escala onde ele funciona como no Chrome.

## 29. Projeto gratuito e de código aberto (26/12/2026)

**Estado:** EM PRODUÇÃO desde 27/12/2026 (PR #74, commit `9f1312e`); TESTADO localmente conforme 29.6 e no CI. Pedido do Arthur (26/12/2026): transformar o ChurrasPlan em um projeto open source definitivo, sem métodos de pagamento, com todas as funções liberadas de graça, inclusive nas próximas atualizações. A licença **MIT** foi escolha do Arthur no mesmo dia.

### 29.1 Decisões

- **Sem cobrança no código.** Saíram as rotas `/api/billing/*`, `/api/planos/*` e `PUT /api/admin/organizacoes/{id}/concessao`, os serviços e telas de assinatura, a dependência `stripe` e as variáveis `BILLING_*` e `STRIPE_*`. A cobrança só existiu em modo de teste, e o checkout já estava desligado em produção.
- **Funções abertas para qualquer conta.** Planejamentos salvos sem limite, análise de custos, comparação avançada, PDF e CSV, modelos de evento, clientes e propostas profissionais e proposta em PDF. "Liberar tudo" vale para funções pagas: permissões de administrador, papéis da equipe, titularidade, CSRF, MFA e isolamento entre organizações continuam iguais.
- **Banco intacto, sem migration.** As tabelas `planos_assinatura`, `assinaturas_usuario`, `assinaturas_organizacao`, `assinaturas_stripe_usuario`, `tentativas_checkout`, `tentativas_checkout_usuario`, `eventos_billing` e `concessoes_organizacao` e a coluna `usuarios.plano` ficam como histórico: nenhum código as usa para conceder ou negar recurso. A exportação LGPD continua entregando os registros antigos de assinatura do titular, e a exclusão da conta não depende mais do provedor. Remover as tabelas exige migration própria, backup e autorização.
- **Licença.** `LICENSE` na raiz, MIT. Modelos 3D de terceiros continuam em CC BY 4.0 (`FrontEnd/creditos-3d.html`), a Archivo em SIL OFL e o Three.js em MIT.

### 29.2 Limites técnicos

Protegem o banco compartilhado e são iguais para todos; não são planos.

| Recurso | Limite | Onde |
|---|---:|---|
| Lojas por organização | 200 | `services/limites_organizacao.py` |
| SKUs comerciais por organização | 10.000 | idem |
| Ofertas por organização (histórico incluído) | 100.000 | idem |
| Campanhas por organização | 500 | idem |
| Importações por mês e organização | 1.000 | idem |
| Membros e convites pendentes por organização | 100 | `services/equipe_organizacao.py` |
| Pedidos ao assistente por conta e dia | 50 | `routers/assistente.py` |

São os números do antigo plano Business e do antigo Premium. O erro de cota passou de `LIMITE_PLANO_ATINGIDO` para `LIMITE_ORGANIZACAO_ATINGIDO`, sem o campo `plano`. `GET /api/parceiro/entitlements` manteve o endereço e devolve só `organizacao_id`, `equipe`, `limites` e `uso`.

### 29.3 Site

- `codigo-aberto.html` substitui `planos.html`: o que está liberado, a licença e como participar. O endereço antigo redireciona de forma permanente na Vercel (`vercel.json`) e no Nginx (`nginx.conf`). Menu e rodapé trocaram "Planos" por "Código aberto", inclusive nos guias gerados.
- `minha-conta.html`: saíram o cartão do plano e a área de assinaturas; as ferramentas aparecem para toda conta que tenha um planejamento salvo.
- `parceiro.html`: saiu a seção "Assinatura comercial"; o feedback do piloto não pergunta mais quanto a pessoa pagaria.
- `operacao.html`: saíram os indicadores de receita. Registro de custos e simulação de cenários continuam.
- `sw.js` v9.3.0 renova o cache dos arquivos estáticos.

### 29.4 Repositório

README, `docs/CONTRIBUTING.md`, `docs/SECURITY.md`, `docs/AGENTS.md`, `.github/copilot-instructions.md`, o modelo de pull request e `PRODUCT.md` foram ajustados para um projeto aberto a contribuições de fora, com branch a partir da `main`.

### 29.5 Segredos no histórico

A varredura por padrões nos 507 commits (26/12/2026) achou uma chave real da Geoapify em `.env.docker.example`, incluída no commit `c256771` e retirada no `7cc70f8` (24/09/2026). Ela não está na versão atual, mas o histórico é público: a chave deve ser trocada no painel da Geoapify e no Render. As demais ocorrências são exemplos ou valores de CI. A auditoria de 01/12/2026 não a tinha visto porque usou um clone parcial.

### 29.6 Comprovação (26/12/2026, local)

| Verificação | Comando | Resultado |
|---|---|---|
| Unidade e integração (SQLite) | `pytest -q -n 4 tests` | 230 aprovados (antes da mudança, na `main`: 242; os testes de cobrança saíram) |
| PostgreSQL 16 real e Alembic | `alembic upgrade head`, `alembic check` e `pytest tests_banco_real` | 11 aprovados, 1 ignorado (específico do MySQL); sem divergência de schema |
| Navegador (Chromium e PostgreSQL) | `pytest -q e2e` | 15 aprovados |
| Frontend estático | `validate_frontend.py`, 10 `scripts/test_*.mjs`, `node --check` | aprovados (37 páginas HTML) |
| Schema e lint | `validate_schema.py`, `ruff` (E9, F63, F7, F82) | aprovados (53 tabelas) |

`tests/test_recursos_gratuitos.py` prova que uma conta comum usa todas as ferramentas, que outra conta recebe 404, que sem login a resposta é 401 e que as rotas antigas de cobrança não existem mais. `tests/test_limites_organizacao.py` cobre os limites da seção 29.2.

Não executado localmente: MySQL real, imagens Docker e o redirecionamento de `planos.html` no Nginx, que ficam com o CI (o job de Docker ganhou essa conferência). O redirecionamento na Vercel foi conferido em produção em 27/12/2026 (308 para `codigo-aberto.html`).

### 29.7 Pendências

- Trocar a chave da Geoapify (29.5) e apagar as variáveis `BILLING_*` e `STRIPE_*` do Render, que deixam de ter efeito.
- Ativar no GitHub o relato privado de vulnerabilidades (Settings, Advanced Security), citado em `docs/SECURITY.md`.
- Decidir se as tabelas históricas de cobrança serão removidas por migration.
- Remover do CI a exceção do `pip-audit` para a CVE-2026-137940 assim que o Pillow publicar uma versão corrigida. A falha derruba o processo em divisões do `ImageMath` com imagens preparadas; nem o projeto nem o ReportLab usam esse módulo, e a API não recebe imagens. Exceção aprovada pelo Arthur em 26/12/2026.
