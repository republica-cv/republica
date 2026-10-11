# ADR-002 — Supabase como infraestrutura gerida, portável para VPS

- **Estado:** Aceite
- **Data:** 2026-10-11

## Problema

O projeto precisa de PostgreSQL, autenticação, storage de ficheiros, vetores para IA e tempo real. Não há Docker na máquina de desenvolvimento e a equipa é pequena. Requisito do fundador: **tudo tem de poder migrar para um VPS próprio no futuro.**

## Opções consideradas

1. **Supabase gerido:** Postgres + Auth + Storage + Realtime + pgvector, open source e self-hostable.
2. **Postgres gerido (Neon) + serviços separados:** mais peças para integrar e manter.
3. **VPS próprio desde o início:** custo operacional (backups, segurança, atualizações) cedo demais.

## Decisão

Usar o **Supabase** (região UE) para base de dados, autenticação, storage, pgvector e realtime, com regras que garantem a portabilidade:

| #   | Regra                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | O schema muda **só por migrações Prisma** no repositório                                                                                      |
| 2   | As apps acedem a dados **só pela nossa API** (`/api/v1`); `supabase-js` nos clientes apenas para auth, realtime e upload, através de adapters |
| 3   | Lógica de servidor **só no `apps/api`**; não usar Edge Functions                                                                              |
| 4   | Auth, storage e realtime atrás de interfaces em `packages/auth`, `packages/notifications` e storage                                           |
| 5   | Storage acedido pelo **protocolo S3**                                                                                                         |
| 6   | Só extensões Postgres standard (pgvector, pg_cron, pgmq, pg_trgm, unaccent)                                                                   |
| 7   | **Nenhum URL `*.supabase.co` no código**; tudo por variáveis de ambiente; as apps usam o domínio próprio                                      |
| 8   | `pg_dump` externo semanal, independente do Supabase                                                                                           |

## Consequências

- Arranque rápido sem Docker; custo de 0 USD em desenvolvimento e desde 25 USD/mês em produção.
- O plano Free pausa após 1 semana sem uso. Só serve para desenvolvimento.
- Custo de MAU acima de 100 mil utilizadores com login (cerca de 0,00325 USD por MAU). Rever a partir dos 300 mil MAU.
- As regras 2 e 3 obrigam a escrever mais código na API do que se usássemos o acesso direto do Supabase. É o preço da portabilidade e de ter o RBAC num só sítio.

## Plataformas afetadas

Todas (servidor).

## Estratégia de migração (para VPS)

| Opção               | Passos                                                                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** (recomendada) | Supabase self-hosted (Docker Compose oficial) no VPS → `pg_dump` completo, incluindo o schema `auth` → `rclone` do storage → trocar variáveis de ambiente e DNS. As passwords migram (bcrypt) |
| **B**               | Postgres + MinIO + serviço de auth próprio → trocar os adapters de auth e storage. Exige migrar os hashes bcrypt para o novo serviço de auth                                                  |

Em ambas: janela de manutenção curta; atualizar os redirects OAuth. As apps instaladas não mudam, porque apontam para o domínio próprio.

## Impacto

- **Manutenção:** baixa enquanto for gerido; após a migração, backups, patches e monitorização passam a ser nossa responsabilidade.
- **Segurança:** RLS ativo e sem políticas para clientes; a service role só existe no servidor ([security.md](../security.md)).
- **Performance:** usar o pooler (Supavisor) para a API; ligação direta só para migrações.
