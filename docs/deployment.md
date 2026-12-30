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

| Componente                                             | Opção inicial                             | Alternativa VPS (ADR-002)                |
| ------------------------------------------------------ | ----------------------------------------- | ---------------------------------------- |
| `apps/web`, `apps/admin`, `apps/civic`, `apps/console` | **Vercel** (região UE)                    | Node + Caddy/Nginx no VPS                |
| `apps/api`                                             | **Railway**, contentor Docker (região UE) | Docker no VPS                            |
| Base de dados, Auth, Storage                           | Supabase                                  | Supabase self-hosted ou Postgres + MinIO |
| Mobile                                                 | EAS Build / Submit / Update               | —                                        |
| Desktop                                                | GitHub Releases + endpoint de updates     | Ficheiros estáticos no VPS               |

A API é sempre empacotada como **imagem Docker**, para correr igual em qualquer sítio.

## Domínios

Domínio oficial: **`republica.cv`**. O registo e a gestão do DNS cabem ao movimento; a delegação para os fornecedores faz-se antes do primeiro deploy público.

| Endereço                                                                         | Aponta para                                                                                           | Uso                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `republica.cv` (+ `www` → redirect)                                              | Vercel                                                                                                | Web pública e PWA; Universal/App Links (`/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json`)                                                          |
| `civica.republica.cv`                                                            | Vercel                                                                                                | Espaço cívico (`apps/civic`): consultas e, mais tarde, assembleias ([civic.md](civic.md))                                                                                   |
| `admin.republica.cv`                                                             | Vercel                                                                                                | Painel administrativo                                                                                                                                                       |
| `gestao.republica.cv`                                                            | Vercel                                                                                                | Painel das organizações (`apps/console`): perfil e equipa de cada partido ou associação ([ADR-019](architecture-decisions/ADR-019-organizacoes-bases.md))                   |
| `api.republica.cv`                                                               | Railway                                                                                               | API `/api/v1`, `/health`, `/ready`                                                                                                                                          |
| `auth.republica.cv`                                                              | Supabase (custom domain, add-on pago)                                                                 | Opcional: esconde o URL `*.supabase.co` nos fluxos OAuth                                                                                                                    |
| `media.republica.cv`                                                             | Storage / CDN                                                                                         | Ficheiros públicos (documentos, imagens)                                                                                                                                    |
| `vote.republica.cv`                                                              | Belenios, **alojamento isolado** (projeto Railway próprio ou VPS dedicado; sem acesso à BD principal) | Só a cabine e as páginas públicas de verificação da votação vinculativa (Fase 2B, [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md#reforços-2026-11-16)) |
| `updates.republica.cv`                                                           | GitHub Releases ou estático                                                                           | Manifesto de atualizações do desktop                                                                                                                                        |
| `staging.republica.cv`, `admin.staging.republica.cv`, `api.staging.republica.cv` | Vercel / Vercel / Railway                                                                             | Ambiente de staging                                                                                                                                                         |

Email: `@republica.cv` com SPF, DKIM e DMARC configurados para o fornecedor SMTP (Fase 2).

## Staging

Primeira versão online: dados **DEMO**, escondida do Google (`APP_ENV=staging` → `robots.txt` bloqueia e as páginas levam `noindex`). Usa o projeto Supabase de desenvolvimento; a produção terá um projeto próprio.

| Serviço      | Onde                                                                | Endereço                      | Publicação                                                                |
| ------------ | ------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| API          | Railway, serviço `api`, ambiente `staging` (região UE)              | `api.staging.republica.cv`    | `deploy-staging.yml` depois do CI verde no `main`                         |
| Web          | Vercel, projeto `republica-web` (Root Directory `apps/web`)         | `staging.republica.cv`        | Integração Git da Vercel (cada merge no `main`; PRs com pré-visualização) |
| Painel       | Vercel, projeto `republica-admin` (Root Directory `apps/admin`)     | `admin.staging.republica.cv`  | Integração Git da Vercel                                                  |
| Cívica       | Vercel, projeto `republica-civic` (Root Directory `apps/civic`)     | `civica.staging.republica.cv` | Integração Git da Vercel                                                  |
| Organizações | Vercel, projeto `republica-console` (Root Directory `apps/console`) | `gestao.staging.republica.cv` | Integração Git da Vercel                                                  |

**Só se constrói o que mudou:** cada app tem um `vercel.json` com `ignoreCommand: npx turbo-ignore`. A Vercel só constrói um projeto quando mudou o código dele ou de um pacote de que depende (o grafo do Turborepo); os outros saltam o build. O plano Hobby limita os builds por dia (em 2026-12-29, um dia de muitas PRs deixou a web «rate limited» durante 24 horas). Se a verificação falhar, a Vercel constrói na mesma.

**Configuração:** o deploy é feito por `.github/workflows/deploy-staging.yml` (migrações → deploy da API → verificação de `/ready`). A Railway descontinuou o `railway.json` («Config as Code»), por isso as definições do serviço `api` ficam no próprio serviço (ambiente `staging`):

- imagem a partir de `apps/api/Dockerfile` (campo _Dockerfile Path_ e variável `RAILWAY_DOCKERFILE_PATH`);
- verificação de saúde em `/ready` (120 s);
- reinício em falha (5 tentativas);
- região EU West (Amsterdão), perto da base de dados do Supabase (Frankfurt).

### Contas (desde 2026-12-10)

Tudo o que é do projeto está na conta dedicada `republicacaboverde@gmail.com`, exceto a Railway.

| Serviço    | Conta                                                                                                                   | O quê                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| GitHub     | Organização **`republica-cv`** (criada pela conta `republicacaboverde`; Owners: `republicacaboverde` e `sukUpirastore`) | Repositório **público** `republica-cv/republica`                                                            |
| Vercel     | `republicacaboverde@gmail.com` (Hobby)                                                                                  | Projetos `republica-web`, `republica-admin`, `republica-civic` e `republica-console`, ligados à organização |
| Railway    | `ark7zion` (Trial; Hobby quando o teste acabar)                                                                         | Projeto `republica`, serviço `api`, ambiente `staging`                                                      |
| Resend     | `republicacaboverde@gmail.com`                                                                                          | Domínio `republica.cv` (região eu-west-1)                                                                   |
| Cloudflare | `republicacaboverde@gmail.com`                                                                                          | Turnstile: widget «República staging», só para `staging.republica.cv`                                       |

O repositório é público desde 2026-12-10: qualquer pessoa pode ler e copiar o código, mas só os membros da organização o alteram. Antes de o tornar público, verificou-se todo o histórico (todas as branches) à procura de segredos: nenhum valor do `.env.local` aparece em nenhum commit. Por ser público, o GitHub Actions é gratuito e sem limite, e a proteção do `main` não exige plano pago.

### Variáveis por serviço

Os valores secretos copiam-se do `.env.local` diretamente para cada serviço; nunca passam pelo repositório nem pelo chat.

| Variável                                                                                    | API | Web | Painel | Cívica | Organizações | Valor em staging                                                                                                            |
| ------------------------------------------------------------------------------------------- | :-: | :-: | :----: | :----: | :----------: | --------------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                                                   |  ✓  |  ✓  |   ✓    |   ✓    |      ✓       | `staging`                                                                                                                   |
| `SUPABASE_URL`                                                                              |  ✓  |  ✓  |   ✓    |   ✓    |      ✓       | do `.env.local`                                                                                                             |
| `SUPABASE_PUBLISHABLE_KEY`                                                                  |     |  ✓  |   ✓    |   ✓    |      ✓       | do `.env.local`                                                                                                             |
| `DATABASE_URL`                                                                              |  ✓  |     |        |        |              | do `.env.local` (Transaction pooler)                                                                                        |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_PRIVATE` |  ✓  |     |        |        |              | do `.env.local`                                                                                                             |
| `GOOGLE_TRANSLATE_API_KEY`                                                                  |  ✓  |     |        |        |              | opcional (sem ela, os idiomas automáticos mostram o português)                                                              |
| `CORS_ORIGINS`                                                                              |  ✓  |     |        |        |              | `https://staging.republica.cv,https://admin.staging.republica.cv`                                                           |
| `TRUST_PROXY`                                                                               |  ✓  |     |        |        |              | `true`                                                                                                                      |
| `PUBLIC_WEB_URL`                                                                            |  ✓  |  ✓  |   ✓    |   ✓    |      ✓       | `https://staging.republica.cv`                                                                                              |
| `SUPABASE_SECRET_KEY`                                                                       |  ✓  |     |        |        |              | do `.env.local` (registo de contas, ADR-016)                                                                                |
| `TURNSTILE_SECRET_KEY`                                                                      |  ✓  |     |        |        |              | `TURNSTILE_SECRET_KEY_STAGING` do `.env.local` (sem ela, o registo responde 503)                                            |
| `TURNSTILE_SITE_KEY`                                                                        |     |  ✓  |        |        |              | `TURNSTILE_SITE_KEY_STAGING` do `.env.local` (pública)                                                                      |
| `GOOGLE_OAUTH_CLIENT_ID`                                                                    |  ✓  |  ✓  |        |        |              | `GOOGLE_OAUTH_CLIENT_ID` do `.env.local` (público; sem ele, não há «Continuar com Google», ADR-017)                         |
| `GOOGLE_OAUTH_CLIENT_SECRET`                                                                |  ✓  |     |        |        |              | `GOOGLE_OAUTH_CLIENT_SECRET` do `.env.local` (o mesmo cliente «REPÚBLICA web» serve o desenvolvimento e a staging)          |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`                        |  ✓  |     |        |        |              | Resend: `smtp.resend.com`, `2587`, `resend`, `RESEND_API_KEY_STAGING` do `.env.local`, `REPÚBLICA <no-reply@republica.cv>`  |
| `PUBLIC_API_URL`, `API_INTERNAL_URL`                                                        |     |  ✓  |   ✓    |   ✓    |      ✓       | `https://api.staging.republica.cv`                                                                                          |
| `ADMIN_URL`                                                                                 |     |     |   ✓    |        |              | `https://admin.staging.republica.cv`                                                                                        |
| `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256`                                                      |     |  ✓  |        |        |              | das contas das lojas, quando existirem (sem eles, os ficheiros de `/.well-known` respondem 404 e as ligações abrem no site) |
| `CIVIC_URL`                                                                                 |     |  ✓  |        |   ✓    |              | `https://civica.staging.republica.cv`                                                                                       |
| `CONSOLE_URL`                                                                               |  ✓  |  ✓  |        |        |      ✓       | `https://gestao.staging.republica.cv`                                                                                       |

A porta da API vem do Railway (`PORT`). A secret key do Supabase só existe na API (nunca na web nem nos painéis). O painel das organizações fala com a API só a partir do servidor (Server Components e Server Actions): não precisa de entrar em `CORS_ORIGINS`.

**Porta do email:** a Railway bloqueia as portas normais de SMTP (25, 465 e 587) nas contas em teste: o envio dava «Connection timeout». Por isso usa-se a porta alternativa **2587** do Resend (STARTTLS, que a API exige em qualquer porta que não seja a 465).

As chaves só da staging ficam no `.env.local` com o sufixo `_STAGING` (`RESEND_API_KEY_STAGING`, `TURNSTILE_SITE_KEY_STAGING`, `TURNSTILE_SECRET_KEY_STAGING`), e daí passam para as variáveis da Railway e da Vercel. Assim, em desenvolvimento, `SMTP_*` e `TURNSTILE_*` continuam vazios: os emails ficam no log da API e o registo não pede CAPTCHA.

### GitHub

- **Environment `staging`** (Settings → Environments), limitado à branch `main`, com os secrets `DIRECT_URL` (Session pooler, para as migrações) e `RAILWAY_TOKEN` (token do projeto, ambiente `staging`).
- **Variável do repositório** `STAGING_DEPLOY=true`: liga o workflow. Sem ela, o deploy não corre.

### DNS (Namecheap → Advanced DNS)

| Tipo  | Host                          | Destino                                            | Para quê                                                                                       |
| ----- | ----------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| CNAME | `api.staging`                 | `p8btjnj5.up.railway.app`                          | API (Railway)                                                                                  |
| TXT   | `_railway-verify.api.staging` | `railway-verify=…`                                 | Prova à Railway que o domínio é nosso (só aparece no painel da Railway, em _Show DNS records_) |
| CNAME | `staging`                     | `1aa6c893a09972c9.vercel-dns-017.com`              | Site (Vercel)                                                                                  |
| CNAME | `admin.staging`               | `194a873b3a2d0148.vercel-dns-017.com`              | Painel (Vercel)                                                                                |
| CNAME | `civica.staging`              | `86a0005e4a621432.vercel-dns-017.com`              | Espaço cívico (Vercel)                                                                         |
| CNAME | `gestao.staging`              | `a446f14a479df852.vercel-dns-017.com`              | Painel das organizações (Vercel)                                                               |
| CNAME | `send`, `rsend`               | `send.forge.rmta.net`, `rsend-euw1.forge.rmta.net` | Envio de email (Resend)                                                                        |
| TXT   | `resend._domainkey`           | `p=MIGfMA0…`                                       | Assinatura DKIM dos emails (Resend)                                                            |
| TXT   | `_dmarc`                      | `v=DMARC1; p=none;`                                | Política DMARC                                                                                 |

O HTTPS é emitido automaticamente pela Vercel e pela Railway.

### Supabase

- **Authentication → URL Configuration:** _Site URL_ `https://staging.republica.cv`; _Redirect URLs_ `https://staging.republica.cv/auth/callback` e `http://localhost:3010/auth/callback` (recuperação de password). Na produção acrescenta-se `https://republica.cv/auth/callback`.
- **Authentication → Sign In / Providers:** _Allow new users to sign up_ **desligado** ([ADR-016](architecture-decisions/ADR-016-registo-de-contas.md)): as contas só se criam pelo registo da API, com Turnstile e limites.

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

**Regra:** sem merge no `main` com checks a falhar. O job **CI verde** junta todos os resultados; a proteção está ativa desde 2026-12-10 (`scripts/github/protect-main.sh`, ver [contributing.md](contributing.md#proteção-do-main)).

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
