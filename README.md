# ChurrasPlan

<p align="center">
  <img src="docs/assets/LogoChurrasPlan.png" alt="Ícone do ChurrasPlan" width="72" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/assets/LogoTXTChurrasPlan.png" alt="ChurrasPlan" width="230" />
</p>

O **ChurrasPlan** planeja churrascos do início ao fim: convidados, quantidades, restrições alimentares, orçamento, lista de compras, preços, histórico, convites com confirmação de presença e onde comprar.

É um projeto de **código aberto, com licença [MIT](LICENSE), e totalmente gratuito**. Todas as funções estão liberadas para qualquer conta: não há planos pagos, assinaturas nem meios de pagamento, e isso vale também para as próximas versões.

- No ar: <https://churrasplan.vercel.app>
- Como contribuir: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)
- Relatar uma vulnerabilidade: [docs/SECURITY.md](docs/SECURITY.md)
- Arquitetura, regras e histórico técnico: [docs/ChurrasPlanSaaS.md](docs/ChurrasPlanSaaS.md)

## O que ele faz

- **Quem organiza** (`index.html`, `planejamento.html`, `minha-conta.html`): cálculo de quantidades, lista de compras, planejamentos salvos sem limite, análise de custos, comparação de ofertas, exportação em PDF e CSV e modelos reutilizáveis.
- **Churrasqueiros e buffets** (`profissional.html`): clientes, propostas com custos e margem e proposta em PDF.
- **Mercados e açougues** (`parceiro.html`): organizações com filiais e equipe, catálogo por SKU, ofertas por CSV, campanhas moderadas e indicadores.
- **Administração** (`admin.html`, `operacao.html`): contas, moderação, auditoria e saúde da operação.

Como o servidor é compartilhado, há limites técnicos contra abuso, iguais para todos: 200 lojas, 10.000 SKUs, 100.000 ofertas, 500 campanhas e 1.000 importações por mês em cada organização (`BackEnd/Python/services/limites_organizacao.py`), 100 pessoas por equipe (`services/equipe_organizacao.py`) e 50 pedidos por dia ao assistente (`routers/assistente.py`). Quem hospeda a própria cópia pode mudar esses números.

## Antes de publicar a sua cópia

Configure `DATA_ENCRYPTION_KEY`, compartilhada entre API e worker, e `BACKUP_ENCRYPTION_KEY`, independente, além das demais variáveis do modelo. Ative a verificação em duas etapas nas contas administrativas. Gere o SEO com `python scripts/build_seo.py --base-url https://SEU_DOMINIO`; a versão local fica fora dos buscadores. O worker de produção sobe junto; em desenvolvimento, use `docker compose --profile worker -f docker-compose.dev.yml up --build` depois de configurar a chave de dados.

Validação da publicação: `python scripts/smoke.py https://SEU_DOMINIO`; carga básica em ambiente de teste: `python scripts/load_smoke.py https://STAGING --requests 30 --concurrency 3`. Agende backup cifrado e prove a restauração em banco isolado; não rode as sementes demonstrativas em produção.

## Estado da plataforma

### Fluxo principal
- adultos e crianças;
- consumidores de álcool;
- vegetarianos/veganos e restrições;
- orçamento opcional;
- carnes, bebidas, carvão, gelo, extras e acompanhamentos;
- necessidade física separada da quantidade comercial de compra;
- custo estimado completo/parcial;
- checklist e preço realmente pago;
- divisão opcional de custos.

### Conta
- cadastro, login, logout;
- verificação de e-mail;
- recuperação de senha;
- sessões em cookies HttpOnly;
- CSRF;
- histórico e repetição de churrascos;
- convites públicos com RSVP;
- área “Onde comprar”.

### Produtos, parceiros e compras

As organizações têm papéis locais e isolamento entre si. Consultas do painel usam a organização do membro; para usuários em mais de uma organização, o cabeçalho `X-Organizacao-ID` é obrigatório. Veja `docs/ChurrasPlanSaaS.md` para a operação atual.

- produto genérico + SKU comercial;
- catálogo genérico amplo por categoria para parceiros: carnes, bebidas, mercearia, laticínios, padaria, hortifruti, congelados, limpeza, higiene e descartáveis;
- marca, variante, fabricante, EAN e embalagem;
- estabelecimentos e ofertas;
- parceiros verificados;
- comparação por preço, distância, avaliação e equilíbrio;
- otimização multiestabelecimento;
- suporte opcional a Geoapify Places, Address Autocomplete e Map Tiles;
- métricas agregadas de parceiros.

### Administração
- papel `admin`;
- dashboard;
- gestão de usuários/papéis/status;
- moderação de estabelecimentos;
- auditoria administrativa;
- limpeza de eventos técnicos antigos.

## Estrutura

```text
ChurrasPlan/
├── BackEnd/Python/
│   ├── alembic/
│   ├── database/
│   ├── middleware/
│   ├── models/
│   ├── routers/
│   ├── schemas/
│   ├── services/
│   ├── sql/
│   ├── tests/
│   ├── tests_banco_real/
│   └── scripts/
├── FrontEnd/
│   ├── assets/
│   ├── css/
│   │   ├── ds.css      # design system Padrão 3d: tokens e componentes
│   │   └── pages/      # um CSS por grupo de páginas
│   ├── fonts/          # Archivo variável (OFL), única família do site
│   ├── guias/          # gerado por scripts/build_seo.py
│   ├── js/
│   ├── manifest.webmanifest
│   └── sw.js
├── e2e/
├── deploy/
├── docs/
├── scripts/
├── .github/workflows/ci.yml
├── docker-compose.dev.yml
├── docker-compose.prod.yml  # override sobre dev; não é a stack independente
└── docker-compose.production.yml  # stack HTTPS/Caddy independente
```

## Banco e Alembic

O Alembic é a fonte de verdade do schema. Head atual: **`20261012_0024`**, incluindo as migrations 0009 organizações, 0010 concessões, 0011 equipe/convites, 0012 filiais/ofertas CSV, 0013 catálogo/campanhas, 0014 a 0016 cobrança de teste (tabelas históricas, sem uso desde 26/12/2026), 0017 modelos de evento, 0018 segurança/MFA/outbox, 0019 growth, 0020 ferramentas profissionais/retenção, 0021 assistente, 0022 privacidade/métricas, 0023 EAN por organização e 0024 contexto mínimo de funis. Veja [a memória técnica mestra](docs/ChurrasPlanSaaS.md) para a matriz integral, rollback e requisitos de validação.


`BackEnd/Python/sql/schema.sql` representa uma **instalação nova** no head atual, em sintaxe MySQL. Para banco existente, e em qualquer instalação PostgreSQL, use migrations.

Banco de produção: **PostgreSQL** (Neon, desde 27/11/2026). Defina `DATABASE_URL` com a URL de conexão direta do provedor; `postgresql://` e `postgres://` são convertidos para o driver psycopg 3. MySQL 8 continua suportado por compatibilidade (`mysql+pymysql://...` ou `DB_DRIVER=mysql`). Detalhes e diferenças de dialeto na [seção 10.1 da memória técnica](docs/ChurrasPlanSaaS.md#101-banco-de-dados-postgresql-neon-desde-27112026).

## Rodar com Docker — desenvolvimento

Pré-requisito: Docker + Docker Compose.

```bash
cp .env.docker.example .env
docker compose -f docker-compose.dev.yml up --build
```

Abra:

```text
http://localhost:8080
```

Swagger:

```text
http://localhost:8080/docs
```

A stack sobe PostgreSQL 18, aplica migrations, garante o catálogo genérico e carrega registros de **referência de planejamento** em desenvolvimento, inicia FastAPI e serve o frontend via Nginx.

Os preços de desenvolvimento existem somente para exercitar orçamento, custo por pessoa e divisão. Para desabilitá-los:

```bash
LOAD_DEMO_DATA=false docker compose -f docker-compose.dev.yml up --build
```

Os valores de referência servem para estimativa de orçamento. Eles não são ofertas comerciais nem preços garantidos; ofertas reais cadastradas e verificadas sempre têm prioridade no cálculo.

## Rodar sem Docker

### Backend

```bash
cd BackEnd/Python
python -m venv .venv
# ative a venv
pip install -r requirements-dev.txt
# banco PostgreSQL local já criado
export DATABASE_URL='postgresql://usuario:senha@127.0.0.1:5432/churrasplan'
alembic upgrade head
# Opcional, recomendado para desenvolvimento local:
python scripts/seed_demo.py
uvicorn main:app --reload --port 8000
```

Sem ofertas cadastradas, o sistema não inventa preços. Com parte da cesta precificada, custo por pessoa e divisão aparecem como **estimativa parcial**; quando todos os itens têm preço, passam a ser estimativas completas.

### Frontend

Em outro terminal:

```bash
cd FrontEnd
python -m http.server 5500
```

Acesse `http://127.0.0.1:5500`.

O visual segue o design system Padrão 3d (`FrontEnd/css/ds.css` mais um CSS por grupo em `FrontEnd/css/pages/`; os volumes isométricos ficam em `FrontEnd/js/volume.js`). Tokens, contratos preservados e regras para novas telas estão na [seção 21 da memória técnica](docs/ChurrasPlanSaaS.md#21-frontend-design-system-padrão-3d-30112026); o mapa de páginas por CSS continua na [seção 20](docs/ChurrasPlanSaaS.md#20-frontend-design-system-brasa-27112026).

## Health checks

```text
GET /api/health
```
Liveness do processo.

```text
GET /api/health/ready
```
Readiness incluindo conexão com o banco.

## Segurança

- Argon2id para senhas (hashes PBKDF2 antigos são migrados no login);
- verificação em duas etapas (TOTP), obrigatória para administradores em produção;
- sessão opaca; só o hash do segredo fica no banco;
- cookie de sessão HttpOnly;
- cookies Secure em produção;
- CSRF para mutações autenticadas;
- tokens de verificação/reset de uso único e persistidos por hash;
- rate limiting de cadastro/login/recuperação/RSVP;
- HMAC para chaves técnicas; IP bruto não é persistido em sessão;
- limite de corpo de requisição;
- security headers + HSTS;
- CORS e hosts explícitos;
- trilha de auditoria administrativa;
- configuração de produção falha cedo quando insegura;
- `pip-audit` e `bandit` no CI.

Em produção, a aplicação também recusa banco diferente de PostgreSQL (psycopg) ou MySQL (PyMySQL).

## LGPD / privacidade

Implementado tecnicamente:
- Termos e Privacidade versionados;
- aceite obrigatório dos documentos necessários;
- marketing separado e opcional;
- exportação da conta em JSON;
- exclusão da conta com reautenticação;
- minimização de métricas;
- Política de Privacidade, Termos e Política de Cookies.

**Antes de publicar a sua cópia**, os documentos precisam receber os dados reais de quem responde pelo serviço (nome ou razão social e canal de privacidade), os fornecedores efetivamente utilizados e revisão jurídica.

## Admin inicial

Não existe senha administrativa hardcoded no repositório. No Windows, use o helper seguro da raiz: ele pede a senha com `Read-Host -AsSecureString`, promove/cria a conta, marca o e-mail do admin como verificado e invalida sessões antigas quando a senha é redefinida.

```powershell
.\scripts\set_admin.ps1 -Email "admin@example.com" -Name "Administrador"
```

No Linux/macOS, após banco/migrations:

```bash
cd BackEnd/Python
ADMIN_EMAIL=admin@example.com \
ADMIN_PASSWORD='uma-senha-forte' \
ADMIN_NAME='Administrador' \
ADMIN_RESET_PASSWORD=true \
python scripts/create_admin.py
```

Nunca grave a senha administrativa em `.env.example`, seed SQL, código-fonte ou histórico do Git.

## PWA

A aplicação possui:
- manifest;
- ícones 192/512/maskable;
- service worker;
- cache de assets e páginas públicas seguras;
- fallback offline;
- aviso de conectividade;
- prompt de instalação quando o navegador disponibiliza.

A API e páginas privadas não são cacheadas pelo service worker. Escritas como checklist/login continuam exigindo conexão; não há fila de sincronização offline nesta versão.

## Testes

### Backend

```bash
cd BackEnd/Python
pytest -q tests
```

### Banco real (PostgreSQL ou MySQL)

Use sempre um banco descartável:

```bash
export DB_TEST_URL='postgresql://usuario:senha@127.0.0.1:5432/churrasplan_test'
# MySQL (compatibilidade): mysql+pymysql://.../churrasplan_test?charset=utf8mb4
export DATABASE_URL="$DB_TEST_URL"
alembic upgrade head
alembic check
pytest -q tests_banco_real
```

### E2E

```bash
python -m playwright install chromium
E2E_BASE_URL=http://127.0.0.1:5500 pytest -q e2e
```

### Rodar a bateria local de uma vez

Windows PowerShell:

```powershell
.\scripts\test_all.ps1
```

Linux/macOS/Git Bash:

```bash
./scripts/test_all.sh
```

Os scripts também suportam banco real e E2E por opção/variável de ambiente (`RUN_DB=1` com `DB_TEST_URL` no Bash; `-MySQL` no PowerShell).

### Validações auxiliares

```bash
python scripts/validate_frontend.py
python scripts/validate_schema.py
find FrontEnd/js -name '*.js' -print0 | xargs -0 -n1 node --check
node --check FrontEnd/sw.js
```

## CI/CD

`.github/workflows/ci.yml` executa:
1. backend em SQLite;
2. migrations/testes contra PostgreSQL 18 real e, por compatibilidade, MySQL 8.4 real;
3. frontend estático;
4. auditoria de dependências/segurança;
5. build das imagens Docker e validação de compose;
6. E2E Chromium contra PostgreSQL real.

Os jobs rodam em pull requests para a `main`. O `CodeQL` faz análise estática de Python e JavaScript; o `Dependabot` propõe atualizações de dependências via PRs direcionados à `main` (minor/patch agrupados por ecossistema, majors em PRs individuais e imagens Docker mensais; veja `.github/dependabot.yml`). As regras de proteção e aprovações obrigatórias ainda devem ser configuradas no GitHub conforme `docs/ChurrasPlanSaaS.md`.

No site oficial, um merge na `main` publica o frontend na Vercel e a API no Render. O workflow deste repositório não faz deploy; quem hospeda a própria cópia escolhe o provedor.

## Produção com Docker + HTTPS

A composição recomendada é a independente:

```bash
cp .env.production.example .env.production
# preencha domínio, SMTP e segredos reais em .env.production (não comite este arquivo)
chmod 600 .env.production
# --env-file é obrigatório: Compose NÃO carrega .env.production por padrão
docker compose --env-file .env.production -f docker-compose.production.yml config --quiet
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Ela usa:

```text
Caddy/HTTPS
  ├─ /api → FastAPI
  └─ site → Nginx frontend
       ↓
PostgreSQL em rede interna
```

Veja `docs/ChurrasPlanSaaS.md`.

## Geoapify

A v6.5 usa Geoapify para mapa, busca de estabelecimentos próximos e autocomplete de endereços. Uma única chave fica somente no backend:

```dotenv
GEOAPIFY_ENABLED=true
GEOAPIFY_SERVER_API_KEY=chave_restrita_ao_backend
```

O frontend não recebe a chave Geoapify. Os Map Tiles são carregados por um endpoint autenticado do próprio ChurrasPlan, que encaminha a requisição à Geoapify e permite cache HTTP no navegador. Isso evita problemas de restrição por referrer/origin e reduz exposição de credenciais.

Fluxo implementado: usuário autenticado abre **Onde comprar** → usa geolocalização ou digita um endereço → o backend consulta Address Autocomplete/Places da Geoapify → o frontend desenha o mapa com MapLibre GL e Map Tiles Geoapify entregues pelo backend → ao arrastar ou alterar o zoom, novos pontos são consultados para a área visível → a lista lateral continua representando os estabelecimentos próximos da localização original → a otimização da cesta continua usando somente ofertas/preços próprios do ChurrasPlan.

Sem a chave de servidor, a página continua funcional com os estabelecimentos cadastrados e a otimização própria; mapa, autocomplete e busca externa ficam desativados de forma graciosa.

## Integrações externas restantes

Ainda exigem credenciais reais:
- SMTP para verificação/reset de e-mail;
- Geoapify conforme configuração acima.

Preços de referência do planejador são **estimativas nacionais de orçamento**, não ofertas comerciais nem preços garantidos. Quando há oferta real/verificada para um item, ela substitui a referência no cálculo.

## Documentação

O arquivo **[docs/ChurrasPlanSaaS.md](docs/ChurrasPlanSaaS.md)** reúne arquitetura, regras matemáticas, segurança, banco, deploy, organizações, campanhas, catálogo, evidências, decisões e links permanentes para as notas históricas. Atualize esse arquivo em vez de criar notas paralelas. Trechos sobre Stripe, Premium e planos descrevem uma fase encerrada em 26/12/2026 (seção 29).

## Como contribuir

Relatos de falhas e pull requests são bem-vindos. O [guia de contribuição](docs/CONTRIBUTING.md) mostra como preparar o ambiente, quais testes rodar e o que a revisão observa.

## Licença

O código é distribuído sob a licença [MIT](LICENSE): pode ser usado, copiado, alterado e redistribuído, inclusive comercialmente, mantendo o aviso de autoria e sem garantia.

Alguns arquivos de terceiros têm licença própria:

- modelos 3D de outros autores em `FrontEnd/assets/3d/`: Creative Commons Atribuição 4.0, com autores e alterações em [`FrontEnd/creditos-3d.html`](FrontEnd/creditos-3d.html) e no manifesto [`scripts/3d/modelos-reais.json`](scripts/3d/modelos-reais.json). Ao reutilizá-los, mantenha o crédito a cada autor;
- fonte Archivo em `FrontEnd/fonts/`: SIL Open Font License 1.1;
- Three.js em `FrontEnd/vendor/`: MIT, com o aviso no próprio diretório.
