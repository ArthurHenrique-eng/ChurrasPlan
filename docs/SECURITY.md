# Segurança

## Relatar uma vulnerabilidade

Use o [relato privado de vulnerabilidade](https://github.com/ArthurHenrique-eng/ChurrasPlan/security/advisories/new) do GitHub. Se ele não estiver disponível, abra uma issue pedindo um canal privado, sem descrever a falha. Não inclua tokens, senhas, dados reais nem provas que acessem contas de terceiros em issues públicas.

Conte qual é o impacto, os passos para reproduzir em uma cópia local e a versão ou o commit testado. Não teste contra contas de outras pessoas nem sobrecarregue o site oficial.

A correção vale para a versão atual da `main`; não há manutenção de versões antigas.

## Superfícies críticas

Sessões, cookies e CSRF, verificação em duas etapas, convites públicos, isolamento por organização, permissões, importações e preços. Dados de uma organização devem permanecer inacessíveis a membros de outra. Nenhum input do navegador pode aprovar estabelecimento ou campanha.

Preços estimativos e métricas de intenção não são transações. O projeto não processa pagamentos. Integrações externas usam destinos controlados, timeout e limites. Senhas usam Argon2id, segredos de MFA e da outbox usam cifra autenticada e backups usam chave independente.

Planejamentos criados sem login só abrem com a chave aleatória do navegador que os criou (cabeçalho `X-Chave-Planejamento`); o id sequencial não é segredo. Login, 2FA, senha de confirmação e recuperação de senha têm limites por conta, além dos limites por IP, porque o IP vem de `X-Forwarded-For` e pode ser forjado por quem chama o host da API diretamente. Detalhes e limites restantes em `docs/ChurrasPlanSaaS.md`, seção 23.

## Antes de publicar uma versão

Resolver vulnerabilidades críticas e altas, executar CI, CodeQL e pip-audit, confirmar MFA administrativo, TLS, SMTP, isolamento, backup com restauração e rollback em ambiente de teste. Configurações externas e permissões do GitHub devem ser conferidas na conta real.
