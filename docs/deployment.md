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

| Endereço                                                                         | Aponta para                                                                                           | Uso                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `republica.cv` (+ `www` → redirect)                                              | Vercel                                                                                                | Web pública e PWA; Universal/App Links (`/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json`)                                                          |
| `civica.republica.cv`                                                            | Vercel                                                                                                | Espaço cívico (`apps/civic`): consultas e, mais tarde, assembleias ([civic.md](civic.md))                                                                                   |
| `admin.republica.cv`                                                             | Vercel                                                                                                | Painel administrativo                                                                                                                                                       |
| `api.republica.cv`                                                               | Railway                                                                                               | API `/api/v1`, `/health`, `/ready`                                                                                                                                          |
| `auth.republica.cv`                                                              | Supabase (custom domain, add-on pago)                                                                 | Opcional: esconde o URL `*.supabase.co` nos fluxos OAuth                                                                                                                    |
| `media.republica.cv`                                                             | Storage / CDN                                                                                         | Ficheiros públicos (documentos, imagens)                                                                                                                                    |
| `vote.republica.cv`                                                              | Belenios, **alojamento isolado** (projeto Railway próprio ou VPS dedicado; sem acesso à BD principal) | Só a cabine e as páginas públicas de verificação da votação vinculativa (Fase 2B, [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md#reforços-2026-11-16)) |
| `updates.republica.cv`                                                           | GitHub Releases ou estático                                                                           | Manifesto de atualizações do desktop                                                                                                                                        |
| `staging.republica.cv`, `admin.staging.republica.cv`, `api.staging.republica.cv` | Vercel / Vercel / Railway                                                                             | Ambiente de staging                                                                                                                                                         |

Email: `@republica.cv` com SPF, DKIM e DMARC configurados para o fornecedor SMTP (Fase 2).

## Staging

Primeira versão online: dados **DEMO**, escondida do Google (`APP_ENV=staging` → `robots.txt` bloqueia e as páginas levam `noindex`). Usa o projeto Supabase de desenvolvimento; a produção terá um projeto próprio.

| Serviço | Onde                                                            | Endereço                      | Publicação                                                                |
| ------- | --------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| API     | Railway, serviço `api`, ambiente `staging` (região UE)          | `api.staging.republica.cv`    | `deploy-staging.yml` depois do CI verde no `main`                         |
| Web     | Vercel, projeto `republica-web` (Root Directory `apps/web`)     | `staging.republica.cv`        | Integração Git da Vercel (cada merge no `main`; PRs com pré-visualização) |
| Painel  | Vercel, projeto `republica-admin` (Root Directory `apps/admin`) | `admin.staging.republica.cv`  | Integração Git da Vercel                                                  |
| Cívica  | Vercel, projeto `republica-civic` (Root Directory `apps/civic`) | `civica.staging.republica.cv` | Integração Git da Vercel                                                  |

**Configuração em código:** `railway.json` (imagem `apps/api/Dockerfile`, verificação de saúde em `/ready`, reinício automático) e `.github/workflows/deploy-staging.yml` (migrações → deploy da API → verificação de `/ready`).

### Variáveis por serviço

Os valores secretos copiam-se do `.env.local` diretamente para cada serviço; nunca passam pelo repositório nem pelo chat.

| Variável                                                                                    | API | Web | Painel | Cívica | Valor em staging                                                                                                            |
| ------------------------------------------------------------------------------------------- | :-: | :-: | :----: | :----: | --------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                                                   |  ✓  |  ✓  |   ✓    |   ✓    | `staging`                                                                                                                   |
| `SUPABASE_URL`                                                                              |  ✓  |  ✓  |   ✓    |   ✓    | do `.env.local`                                                                                                             |
| `SUPABASE_PUBLISHABLE_KEY`                                                                  |     |  ✓  |   ✓    |   ✓    | do `.env.local`                                                                                                             |
| `DATABASE_URL`                                                                              |  ✓  |     |        |        | do `.env.local` (Transaction pooler)                                                                                        |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_PRIVATE` |  ✓  |     |        |        | do `.env.local`                                                                                                             |
| `GOOGLE_TRANSLATE_API_KEY`                                                                  |  ✓  |     |        |        | opcional (sem ela, os idiomas automáticos mostram o português)                                                              |
| `CORS_ORIGINS`                                                                              |  ✓  |     |        |        | `https://staging.republica.cv,https://admin.staging.republica.cv`                                                           |
| `TRUST_PROXY`                                                                               |  ✓  |     |        |        | `true`                                                                                                                      |
| `PUBLIC_WEB_URL`                                                                            |  ✓  |  ✓  |   ✓    |   ✓    | `https://staging.republica.cv`                                                                                              |
| `SUPABASE_SECRET_KEY`                                                                       |  ✓  |     |        |        | do `.env.local` (registo de contas, ADR-016)                                                                                |
| `TURNSTILE_SECRET_KEY`                                                                      |  ✓  |     |        |        | do painel da Cloudflare (sem ela, o registo responde 503)                                                                   |
| `TURNSTILE_SITE_KEY`                                                                        |     |  ✓  |        |        | do painel da Cloudflare (pública)                                                                                           |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`                        |  ✓  |     |        |        | do fornecedor de email (sem eles, o registo responde 503)                                                                   |
| `PUBLIC_API_URL`, `API_INTERNAL_URL`                                                        |     |  ✓  |   ✓    |   ✓    | `https://api.staging.republica.cv`                                                                                          |
| `ADMIN_URL`                                                                                 |     |     |   ✓    |        | `https://admin.staging.republica.cv`                                                                                        |
| `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256`                                                      |     |  ✓  |        |        | das contas das lojas, quando existirem (sem eles, os ficheiros de `/.well-known` respondem 404 e as ligações abrem no site) |
| `CIVIC_URL`                                                                                 |     |  ✓  |        |   ✓    | `https://civica.staging.republica.cv`                                                                                       |

A porta da API vem do Railway (`PORT`). A secret key do Supabase só existe na API (nunca na web nem no painel).

### GitHub

- **Environment `staging`** (Settings → Environments), limitado à branch `main`, com os secrets `DIRECT_URL` (Session pooler, para as migrações) e `RAILWAY_TOKEN` (token do projeto, ambiente `staging`).
- **Variável do repositório** `STAGING_DEPLOY=true`: liga o workflow. Sem ela, o deploy não corre.

### DNS (Namecheap → Advanced DNS)

Registos `CNAME` para `staging`, `admin.staging`, `civica.staging` e `api.staging`, com os destinos que a Vercel e o Railway indicam ao associar cada domínio. O HTTPS é emitido automaticamente por cada fornecedor.

### Supabase

Em Authentication → URL Configuration, acrescentar `https://staging.republica.cv/auth/callback` às Redirect URLs (recuperação de password).

### Manter o projeto Supabase ativo

O plano grátis pausa o projeto após 7 dias sem atividade. Um monitor externo de uptime a consultar `https://api.staging.republica.cv/ready` (que toca na base de dados) a cada poucos minutos mantém-no ativo e avisa se a staging cair.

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

**Regra:** sem merge no `main` com checks a falhar. O job **CI verde** junta todos os resultados; a proteção aplica-se com `scripts/github/protect-main.sh` (ver [contributing.md](contributing.md#proteção-do-main)). Em repositório privado exige GitHub Pro.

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

- Funcionalidades novas atrás de **feature flags**, desligáveis sem deploy ([feature-flags.md](feature-flags.md)).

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
