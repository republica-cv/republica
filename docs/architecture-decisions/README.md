# Architecture Decision Records (ADR)

Cada decisão arquitetónica importante fica registada aqui. Um ADR **aceite** prevalece sobre a [especificação](../specification.md) quando houver diferença.

| ADR                                                    | Título                                                                                                                                | Estado                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| [ADR-001](ADR-001-monorepo-pnpm-turborepo.md)          | Monorepo com pnpm + Turborepo                                                                                                         | Aceite                  |
| [ADR-002](ADR-002-supabase-infraestrutura-portavel.md) | Supabase como infraestrutura gerida, portável para VPS                                                                                | **Aceite** (2026-10-11) |
| [ADR-003](ADR-003-api-dedicada-fastify.md)             | API dedicada em `apps/api` (Fastify)                                                                                                  | Aceite                  |
| [ADR-004](ADR-004-autenticacao-supabase-auth.md)       | Supabase Auth atrás de um adapter (substitui Auth.js)                                                                                 | Aceite                  |
| [ADR-005](ADR-005-desktop-tauri-spa.md)                | Desktop: Tauri 2 com SPA Vite + React                                                                                                 | Aceite                  |
| [ADR-006](ADR-006-mobile-expo.md)                      | Mobile: Expo com UI própria e lógica partilhada                                                                                       | Aceite                  |
| [ADR-007](ADR-007-sincronizacao-offline.md)            | Sincronização: servidor autoritativo + fila offline idempotente                                                                       | Aceite                  |
| [ADR-008](ADR-008-design-tokens.md)                    | Design tokens com fonte única em JSON                                                                                                 | Aceite                  |
| [ADR-009](ADR-009-ia-provider-agnostic-rag.md)         | IA provider-agnostic com RAG em pgvector                                                                                              | Aceite                  |
| [ADR-010](ADR-010-pesquisa-postgres-fts.md)            | Pesquisa: Postgres full-text primeiro, Meilisearch depois                                                                             | Aceite                  |
| [ADR-011](ADR-011-identidade-visual-navegacao.md)      | Identidade visual oficial e sidebar na web                                                                                            | Aceite                  |
| [ADR-012](ADR-012-niveis-de-voto-belenios.md)          | Quatro níveis de voto; Belenios para votação vinculativa (reforços de 2026-11-16: urna isolada, MFA para votar, subdomínio exclusivo) | Aceite                  |
| [ADR-013](ADR-013-verificacao-identidade-kyc.md)       | Verificação de identidade por documento + selfie                                                                                      | Aceite                  |
| [ADR-014](ADR-014-typescript-6.md)                     | Fixar TypeScript 6.0 (não 7)                                                                                                          | Aceite                  |
| [ADR-015](ADR-015-traducao-automatica.md)              | Idiomas em dois grupos: tradução nossa + automática (Google)                                                                          | Aceite                  |
| [ADR-016](ADR-016-registo-de-contas.md)                | Registo pela API (Turnstile, limites) com a password escolhida depois de confirmar o email                                            | Aceite                  |
| [ADR-017](ADR-017-entrar-com-google.md)                | Entrar com Google pela API (OAuth com PKCE), sem o fornecedor do Supabase                                                             | Aceite                  |
| [ADR-018](ADR-018-relatorios-pdf.md)                   | Relatórios em PDF gerados na API (pdfkit), etiquetados (PDF/UA) e com a letra da marca                                                | Aceite                  |
| [ADR-019](ADR-019-organizacoes-bases.md)               | Organizações: bases de partidos e associações numa plataforma neutra, com dois painéis                                                | Proposto                |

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
