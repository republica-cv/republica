# REPÚBLICA

**LIBERDADE • EVOLUÇÃO • PROSPERIDADE**

Superapp cívica, política e participativa para web, PWA, iOS, Android, Windows, macOS e Linux.

> Estado: **planeamento concluído, Fase 1 por iniciar.** Ainda não existe código.

## O que é

A REPÚBLICA junta numa só plataforma:

- **Movimento:** manifesto, princípios, liderança, estrutura.
- **Ágora:** debates, consultas, polls e grupos.
- **Propostas:** com problema, solução, custo, fontes, versões e estado.
- **Conhecimento:** documentos, media, Observatório de dados, assistente IA com fontes.
- **Participação:** membros, voluntariado, agenda, núcleos locais, diáspora.
- **Transparência:** receitas, despesas, doações e auditorias.

## Arquitetura em resumo

| Camada                | Tecnologia                                  |
| --------------------- | ------------------------------------------- |
| Monorepo              | pnpm + Turborepo                            |
| Web e admin           | Next.js + Tailwind + shadcn/ui              |
| Mobile                | React Native + Expo (EAS)                   |
| Desktop               | Tauri 2 + Vite + React                      |
| API                   | Fastify + TypeScript (`apps/api`)           |
| Infraestrutura gerida | Supabase: Postgres, Auth, Storage, pgvector |
| ORM                   | Prisma                                      |

Toda a infraestrutura pode ser migrada para um VPS próprio ([ADR-002](docs/architecture-decisions/ADR-002-supabase-infraestrutura-portavel.md)).

## Documentação

| Documento                                                                           | Conteúdo                                                           |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [specification.md](docs/specification.md)                                           | Especificação original do produto (fonte de requisitos)            |
| [architecture.md](docs/architecture.md)                                             | Visão geral da arquitetura                                         |
| [roadmap.md](docs/roadmap.md)                                                       | Fases e entregas                                                   |
| [setup.md](docs/setup.md)                                                           | Preparar o ambiente de desenvolvimento                             |
| [supabase-setup.md](docs/supabase-setup.md)                                         | Passo a passo: criar o projeto Supabase e o `.env.local`           |
| [database.md](docs/database.md)                                                     | Modelo de dados                                                    |
| [api.md](docs/api.md)                                                               | Convenções da API `/api/v1`                                        |
| [security.md](docs/security.md)                                                     | Segurança e threat model                                           |
| [synchronization.md](docs/synchronization.md)                                       | Sincronização entre dispositivos e offline                         |
| [feature-flags.md](docs/feature-flags.md)                                           | Ligar e desligar funcionalidades sem nova versão                   |
| [design-system.md](docs/design-system.md)                                           | Tokens, tipografia, componentes                                    |
| [mobile.md](docs/mobile.md) · [desktop.md](docs/desktop.md) · [pwa.md](docs/pwa.md) | Plataformas                                                        |
| [ai.md](docs/ai.md)                                                                 | Assistente da República (RAG)                                      |
| [voting.md](docs/voting.md)                                                         | Sistema de voto: apoios, sondagens, consultas, votação vinculativa |
| [accessibility.md](docs/accessibility.md) · [localization.md](docs/localization.md) | Acessibilidade e idiomas                                           |
| [deployment.md](docs/deployment.md)                                                 | Ambientes, CI/CD, distribuição                                     |
| [contributing.md](docs/contributing.md)                                             | Regras de contribuição e Definition of Done                        |
| [architecture-decisions/](docs/architecture-decisions/README.md)                    | ADRs                                                               |
