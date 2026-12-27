# Engenharia do ChurrasPlan

Trabalhe em uma branch própria criada da `main`, ou na indicada pelo mantenedor; a `main` recebe só pull requests aprovados, e cada merge publica o site. A memória canônica é `docs/ChurrasPlanSaaS.md`; leia-a antes de alterar o código. Não crie notas concorrentes de fases em docs/.

- Preserve o monólito modular FastAPI/SQLAlchemy/PostgreSQL (MySQL suportado por compatibilidade) e o frontend/PWA existente.
- Mantenha necessidade física, compra comercial e custo separados; cálculos determinísticos nunca são delegados a IA.
- Novos dados persistentes exigem migration Alembic reversível, índices/constraints, testes em banco real (PostgreSQL e MySQL), atualização de schema.sql e memória técnica.
- Cada leitura/escrita B2B valida organização e papel no backend. IDs da interface não concedem acesso. Cotas usam lock até commit.
- Mutações autenticadas exigem CSRF. Admin em produção exige MFA validado. Senhas novas usam Argon2id; hashes PBKDF2 legados são atualizados no login.
- Não registre credenciais, tokens, cookies, corpos, coordenadas ou dados pessoais nos logs. Não exponha chaves no frontend.
- Não transforme referência de orçamento em oferta real nem intenção em venda.
- O projeto é gratuito e de código aberto (MIT): não adicione planos, assinaturas, bloqueio de função nem meios de pagamento. Limites técnicos são iguais para todos e ficam em `services/limites_organizacao.py`, `services/equipe_organizacao.py` e `routers/assistente.py`. As tabelas antigas de cobrança são históricas; não as use nem as remova sem migration própria e autorização.
- Evite sementes demonstrativas em produção.
- Rode testes backend, scripts frontend, schema parity, Alembic/PostgreSQL/MySQL e E2E para fluxos modificados. Confira CI/CodeQL da revisão entregue.
- Descreva alterações, evidências e gates externos na memória técnica. Não declare produção pronta sem restore, staging, SMTP, credenciais e configuração reais.
