# Deployment, CI/CD e distribuição

## Ambientes

| Ambiente      | Base de dados                                        | Uso                         |
| ------------- | ---------------------------------------------------- | --------------------------- |
| `development` | Projeto Supabase dev (Free)                          | Desenvolvimento local       |
| `test`        | Projeto Supabase de testes ou Postgres efémero no CI | Testes de integração e E2E  |
| `staging`     | Projeto Supabase staging                             | Validação antes de produção |
| `production`  | Projeto Supabase Pro, região UE                      | Público                     |

Cada ambiente tem os seus secrets, guardados nos _environments_ do GitHub Actions e no hosting.

## Hosting (decidido em 2026-10-11)

| Componente                   | Opção inicial                             | Alternativa VPS (ADR-002)                |
| ---------------------------- | ----------------------------------------- | ---------------------------------------- |
| `apps/web`, `apps/admin`     | **Vercel** (região UE)                    | Node + Caddy/Nginx no VPS                |
| `apps/api`                   | **Railway**, contentor Docker (região UE) | Docker no VPS                            |
| Base de dados, Auth, Storage | Supabase                                  | Supabase self-hosted ou Postgres + MinIO |
| Mobile                       | EAS Build / Submit / Update               | —                                        |
| Desktop                      | GitHub Releases + endpoint de updates     | Ficheiros estáticos no VPS               |

A API é sempre empacotada como **imagem Docker**, para correr igual em qualquer sítio.

## Domínios

Domínio oficial: **`republica.cv`**. O registo e a gestão do DNS cabem ao movimento; a delegação para os fornecedores faz-se antes do primeiro deploy público.

| Endereço                                           | Aponta para                                                                                           | Uso                                                                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `republica.cv` (+ `www` → redirect)                | Vercel                                                                                                | Web pública e PWA; Universal/App Links (`/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json`)                                                          |
| `admin.republica.cv`                               | Vercel                                                                                                | Painel administrativo                                                                                                                                                       |
| `api.republica.cv`                                 | Railway                                                                                               | API `/api/v1`, `/health`, `/ready`                                                                                                                                          |
| `auth.republica.cv`                                | Supabase (custom domain, add-on pago)                                                                 | Opcional: esconde o URL `*.supabase.co` nos fluxos OAuth                                                                                                                    |
| `media.republica.cv`                               | Storage / CDN                                                                                         | Ficheiros públicos (documentos, imagens)                                                                                                                                    |
| `vote.republica.cv`                                | Belenios, **alojamento isolado** (projeto Railway próprio ou VPS dedicado; sem acesso à BD principal) | Só a cabine e as páginas públicas de verificação da votação vinculativa (Fase 2B, [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md#reforços-2026-11-16)) |
| `updates.republica.cv`                             | GitHub Releases ou estático                                                                           | Manifesto de atualizações do desktop                                                                                                                                        |
| `staging.republica.cv`, `api.staging.republica.cv` | Vercel / Railway                                                                                      | Ambiente de staging                                                                                                                                                         |

Email: `@republica.cv` com SPF, DKIM e DMARC configurados para o fornecedor SMTP (Fase 2).

## Pipeline (GitHub Actions)

```text
PR / push
 → install (cache pnpm) → lint → typecheck → unit tests          (turbo, só o que mudou)
 → build web/admin/api → build desktop (3 SO, só em release) → EAS build (só em release)
 → security: CodeQL, pnpm audit, gitleaks
 → integration tests (API + BD)
 → e2e Playwright (web)
 → validação de artefactos (tamanho do bundle, Lighthouse CI)
 → deploy: preview (PR) · staging (main) · production (tag vX.Y.Z, com aprovação manual)
```

Pipelines separados por área (`web`, `api`, `mobile`, `desktop`, `packages`, `infrastructure`), disparados por filtros de caminho.

**Regra:** a branch `main` está protegida. Sem merge com checks críticos a falhar.

## Migrações de base de dados

- `prisma migrate deploy` corre no pipeline **antes** do deploy da API.
- As migrações são **compatíveis com a versão anterior** (expand → migrate → contract), porque há apps mobile e desktop antigas em uso.
- Antes de uma migração em produção, faz-se um backup manual.

## Releases

- **SemVer** + Conventional Commits; changelog gerado com Changesets.
- **Canais:** `beta` → `staging` → `production`.
- **Rollback:**

| Componente | Como reverter                                     |
| ---------- | ------------------------------------------------- |
| Web        | Redeploy da versão anterior                       |
| API        | Imagem anterior                                   |
| Mobile     | EAS Update anterior                               |
| Desktop    | Manifesto de update aponta para a versão anterior |

- Funcionalidades novas atrás de **feature flags**, desligáveis sem deploy.

## Distribuição de apps

Ver [mobile.md](mobile.md) e [desktop.md](desktop.md): lojas, assinatura, notarização e contas necessárias.

## Observabilidade

| Peça            | Implementação                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Health checks   | `/health` (o processo está vivo) e `/ready` (BD e dependências acessíveis)                             |
| Logs            | Estruturados em JSON                                                                                   |
| Tracing         | OpenTelemetry                                                                                          |
| Erros e crashes | **Sentry** em web, API, mobile (`@sentry/react-native`) e desktop; self-hostable se migrarmos para VPS |
| Uptime          | Monitor externo nos health checks                                                                      |
