# Architecture Decision Records (ADR)

Cada decisão arquitetónica importante fica registada aqui. Um ADR **aceite** prevalece sobre a [especificação](../specification.md) quando houver diferença.

| ADR | Título | Estado |
|---|---|---|
| [ADR-001](ADR-001-monorepo-pnpm-turborepo.md) | Monorepo com pnpm + Turborepo | Aceite |
| [ADR-002](ADR-002-supabase-infraestrutura-portavel.md) | Supabase como infraestrutura gerida, portável para VPS | **Aceite** (2026-10-11) |
| [ADR-003](ADR-003-api-dedicada-fastify.md) | API dedicada em `apps/api` (Fastify) | Aceite |
| [ADR-004](ADR-004-autenticacao-supabase-auth.md) | Supabase Auth atrás de um adapter (substitui Auth.js) | Aceite |
| [ADR-005](ADR-005-desktop-tauri-spa.md) | Desktop: Tauri 2 com SPA Vite + React | Proposto |
| [ADR-006](ADR-006-mobile-expo.md) | Mobile: Expo com UI própria e lógica partilhada | Proposto |
| [ADR-007](ADR-007-sincronizacao-offline.md) | Sincronização: servidor autoritativo + fila offline idempotente | Proposto |
| [ADR-008](ADR-008-design-tokens.md) | Design tokens com fonte única em JSON | Proposto |
| [ADR-009](ADR-009-ia-provider-agnostic-rag.md) | IA provider-agnostic com RAG em pgvector | Proposto |
| [ADR-010](ADR-010-pesquisa-postgres-fts.md) | Pesquisa: Postgres full-text primeiro, Meilisearch depois | Proposto |

**Estados:** Proposto → Aceite → (Substituído por ADR-XXX | Obsoleto).

## Modelo

```markdown
# ADR-XXX — Título

- **Estado:** Proposto | Aceite | Substituído por ADR-YYY
- **Data:** AAAA-MM-DD

## Problema
## Opções consideradas
## Decisão
## Consequências
## Plataformas afetadas
## Estratégia de migração
## Impacto
- **Manutenção:**
- **Segurança:**
- **Performance:**
```
