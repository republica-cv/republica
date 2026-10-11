# Base de dados

PostgreSQL gerido pelo Supabase, acedido pelo `apps/api` através do Prisma. O schema vive em `packages/database/prisma/schema.prisma`.

## Regras

- **Migrações Prisma são a única forma de mudar o schema.** Nada de alterações no painel do Supabase.
- Chaves primárias **UUID** (`gen_random_uuid()`).
- `snake_case` nas tabelas e colunas (`@@map` / `@map` no Prisma).
- Todas as tabelas têm `created_at` e `updated_at`. Entidades de conteúdo têm também `published_at`, `version` e `deleted_at` (soft delete).
- Só extensões standard: `pgcrypto`, `pgvector`, `pg_trgm`, `unaccent`, `pg_cron`, `pgmq`. Funcionam em qualquer Postgres.
- Não guardar dados sensíveis sem necessidade. Nunca guardar opinião política individual, por exemplo intenção de voto.
- Entidades críticas têm tabela de versões e entradas em `audit_logs`.

## Relação com o Supabase Auth

O Supabase guarda as credenciais no schema `auth` (`auth.users`). A nossa tabela `users` usa **o mesmo UUID** e guarda apenas o que é nosso. A API nunca lê nem escreve diretamente no schema `auth`; usa o adapter de `packages/auth`.

## Domínios e tabelas

### Identidade e acesso
| Tabela | Notas |
|---|---|
| `users` | id = id do Supabase Auth; estado (ativo, suspenso, eliminado) |
| `profiles` | nome público, avatar, bio, município (opcional) |
| `roles`, `permissions`, `role_permissions`, `user_roles` | RBAC; `user_roles` com âmbito opcional (região ou município) |
| `sessions`, `devices` | dispositivo, plataforma, último acesso, revogação |
| `user_preferences` | idioma, tema, acessibilidade, sync |
| `consents` | tipo, versão do texto, data, revogação |

### Conteúdo (CMS)
| Tabela | Notas |
|---|---|
| `pages`, `posts` | slug, status, locale, visibility, version |
| `proposals`, `proposal_versions` | todos os campos da secção 12 da especificação; estado com máquina de estados |
| `documents`, `document_versions` | categoria, ficheiro no Storage, tags |
| `media` | tipo, ficheiro, legendas, transcrição |
| `faqs` | — |
| `content_translations` | traduções por entidade e locale |

### Participação
| Tabela | Notas |
|---|---|
| `comments` | polimórfica (alvo: tipo + id), hierarquia por `parent_id` |
| `votes` | única por utilizador e alvo |
| `polls`, `poll_options`, `poll_votes` | — |
| `consultations`, `consultation_responses` | — |
| `events`, `event_registrations` | capacidade, estado da inscrição |
| `memberships` | estado, data de adesão, consentimento |
| `volunteers`, `volunteer_skills`, `volunteer_opportunities` | localização só ao nível do município |
| `groups`, `group_members` | Ágora |
| `reputation_events` | reputação não financeira, apenas informativa |

### Território
`regions`, `municipalities`, `parishes`, `local_chapters`, `diaspora_communities`.

### Transparência e dados
`donations`, `expenses`, `suppliers`, `contracts`, `financial_reports`, `datasets`, `indicators`, `indicator_values` (cada valor com fonte, data e metodologia obrigatórias).

### Sistema
| Tabela | Notas |
|---|---|
| `saved_items`, `reading_progress` | sincronizados entre dispositivos |
| `sync_operations` | registo de operações aplicadas, com chave de idempotência |
| `notifications`, `notification_preferences` | por categoria e canal |
| `reports` | denúncias e moderação |
| `audit_logs` | quem, o quê, quando, antes e depois; só acrescenta |
| `feature_flags` | — |
| `ai_sources`, `ai_chunks` (vector), `ai_conversations`, `ai_messages` | Fase 4 |

## Índices

- Cada chave estrangeira tem índice.
- `slug` único por locale.
- Índices compostos para os filtros principais: `(status, published_at)`, `(municipality_id, status)`.
- GIN (`tsvector`) para pesquisa full-text em português; `pg_trgm` para pesquisa aproximada.
- HNSW em `ai_chunks.embedding`.

## Seed DEMO

Segundo a secção 49 da especificação: 10 propostas, 10 notícias, 5 eventos, 10 documentos, 5 municípios, 10 indicadores, 5 utilizadores com papéis diferentes, 3 dispositivos por utilizador, operações de sync, notificações e itens guardados. Todos os títulos começam por `[DEMO]` e têm `is_demo = true`.

## Backups e portabilidade

- **Supabase Pro:** backups diários automáticos.
- **Independentemente do plano:** `pg_dump` semanal para storage externo, para não dependermos só do fornecedor.
- **Migração para VPS:** `pg_dump` (incluindo o schema `auth`) → `pg_restore`. Ver [ADR-002](architecture-decisions/ADR-002-supabase-infraestrutura-portavel.md).
