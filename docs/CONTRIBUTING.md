# Contribuir

O ChurrasPlan é gratuito, de código aberto e tem licença [MIT](../LICENSE). Relatos de falhas, ideias e pull requests são bem-vindos. Ao enviar uma contribuição, você concorda que ela seja distribuída sob a mesma licença.

## Relatar um problema

Abra uma [issue](https://github.com/ArthurHenrique-eng/ChurrasPlan/issues) com o que aconteceu, o que você esperava e os passos para reproduzir. As issues são públicas: não inclua senhas, tokens nem dados pessoais. Vulnerabilidades seguem outro caminho, descrito em [SECURITY.md](SECURITY.md).

## Preparar o ambiente

O [README](../README.md) mostra como rodar com Docker ou sem ele. Antes de mudanças maiores, leia também [AGENTS.md](AGENTS.md), com as regras de engenharia, e as seções da [memória técnica](ChurrasPlanSaaS.md) sobre a parte que você vai alterar.

## Enviar uma mudança

1. Faça um fork e crie uma branch a partir da `main`.
2. Mantenha o pull request pequeno e com um só objetivo. Para algo grande, abra uma issue antes, para combinar o caminho.
3. Use commits por domínio, como `fix(auth): ...` ou `feat(catalogo): ...`.
4. Rode os testes: `scripts/test_all.sh` (Windows: `scripts/test_all.ps1`). Mudanças de banco pedem também a bateria com PostgreSQL e MySQL reais; mudanças de tela, os testes no navegador. Os comandos estão no README.
5. Abra o pull request para a `main` e preencha o modelo com o problema, o comportamento final e os testes que você executou.

O CI roda tudo de novo, e a pessoa que mantém o projeto revisa antes do merge. Cada merge na `main` publica o site oficial.

## O que a revisão observa

- **Tudo gratuito.** O projeto não aceita planos pagos, bloqueio de função por assinatura nem meios de pagamento. Limites técnicos contra abuso são iguais para todos.
- **Cálculos.** Mudanças em quantidades, custos ou arredondamentos explicam a premissa e trazem testes de regressão.
- **Dados.** Toda mudança persistente usa Alembic, nunca `create_all` em produção. Migrations publicadas não são reescritas: a correção entra em uma nova revisão. O `schema.sql` serve só como referência de instalação nova.
- **Segurança.** Autorização e isolamento entre organizações são verificados no backend. Nenhum segredo entra no Git, nem em exemplos.
- **Conteúdo de terceiros.** Imagens, fontes e modelos 3D precisam de licença compatível e crédito.

Versionamento: SemVer para a API.
