# ADR-003 — API dedicada em `apps/api` (Fastify)

- **Estado:** Aceite
- **Data:** 2026-10-11

## Problema

A especificação lista `packages/api`, mas não prevê um servidor. A API tem de servir web, mobile, desktop, admin e parceiros, com RBAC, sync, notificações e IA. O desktop (Tauri) não corre servidor Next.js.

## Opções consideradas

1. **Route handlers do Next.js (`apps/web`):** acopla a API ao deploy da web; limites de execução serverless para workers e IA.
2. **Acesso direto ao Supabase com RLS:** menos código, mas lógica e RBAC espalhados em SQL e dependência forte do Supabase (contraria o ADR-002).
3. **Servidor dedicado Fastify + TypeScript:** independente, testável, portável em Docker.
4. **NestJS:** mais estrutura, mas mais pesado e verboso.

## Decisão

Criar **`apps/api`** com Fastify + TypeScript, Zod (via `fastify-type-provider-zod`), Prisma, pino e OpenAPI gerado. O `packages/api` passa a conter **contratos e cliente tipado**. Workers (filas pgmq, tarefas pg_cron, ingestão IA) vivem no mesmo código, com entrypoint separado.

## Consequências

- Uma única porta de entrada para dados e autorização.
- Mais um serviço a fazer deploy (imagem Docker).
- A web chama a API a partir do servidor (SSR) e do cliente; a latência é aceitável se ambas ficarem na mesma região.

## Plataformas afetadas

Todas as apps (consomem a API).

## Estratégia de migração

A imagem Docker corre em qualquer PaaS ou VPS. Uma futura API GraphQL pode coexistir no mesmo servidor (Mercurius).

## Impacto

- **Manutenção:** regras de negócio num só sítio, testáveis sem UI.
- **Segurança:** autorização centralizada; secrets só no servidor.
- **Performance:** Fastify tem baixo overhead; escala horizontalmente sem estado (stateless).
