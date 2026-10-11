# CLAUDE.md — Regras para agentes neste repositório

Projeto **REPÚBLICA**, uma superapp cívica multiplataforma. Requisitos completos em [docs/specification.md](docs/specification.md). Decisões em [docs/architecture-decisions/](docs/architecture-decisions/README.md); um ADR aceite prevalece sobre a especificação.

## Idioma

- Documentação, mensagens ao utilizador e commits em **português (PT)**.
- Código (identificadores, nomes de ficheiros) em inglês.

## Antes de alterar código

1. Ler a arquitetura existente e o ADR relevante.
2. Reutilizar packages existentes antes de criar novos.
3. Validar no monorepo: `pnpm check`.

## Git

- **Nunca commitar nem fazer push direto para o `main`.** Trabalhar numa branch (`feat/…`, `fix/…`, `chore/…`), abrir PR com `gh pr create`, esperar o CI verde e só então fazer merge por squash (`gh pr merge --squash --delete-branch`).
- Antes de cada commit, confirmar que não entram segredos (o CI corre gitleaks, mas não se depende só dele).

## Regras de arquitetura

- Lógica de negócio, validação (Zod) e permissões vivem em `packages/*` e no `apps/api`, **nunca na UI**.
- Autorização é **sempre verificada no `apps/api`**. O frontend só esconde ou mostra elementos.
- As apps (web, mobile, desktop, admin) acedem a dados **só pela API `/api/v1`**. Não usar `supabase-js` para ler ou escrever tabelas a partir dos clientes; usá-lo apenas para auth, realtime e upload, através dos adapters (ADR-002).
- O schema muda **apenas por migrações Prisma**. Nunca editar tabelas no painel do Supabase.
- Não usar Supabase Edge Functions. Lógica de servidor vai para `apps/api`.
- Nunca escrever `*.supabase.co` no código. Os URLs vêm de variáveis de ambiente.
- Nenhuma string visível ao utilizador fica hardcoded: tudo passa por `packages/localization`.
- Toda a funcionalidade trata estados de loading, erro, vazio, offline e sync quando aplicável.

## Conteúdo

- **Não inventar** posições políticas, manifesto, programa ou números.
- Dados de desenvolvimento são marcados como **DEMO**.
- Indicadores sem fonte não são publicados.

## Nunca

Secrets no código · ignorar erros TypeScript · endpoints sem autorização · passwords em texto · expor localização exata de pessoas · dark patterns ou urgência artificial · assumir que um ecrã web funciona automaticamente em mobile ou desktop.

## Definition of Done

Ver [docs/contributing.md](docs/contributing.md#definition-of-done).
