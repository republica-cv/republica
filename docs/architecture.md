# Arquitetura

## 1. Princípios

1. **Uma fonte de verdade.** Tipos, validação, regras de negócio, permissões, cliente API, i18n, tokens e sincronização são escritos uma vez em `packages/`.
2. **A API é a única porta de acesso aos dados.** Web, mobile, desktop, admin e integrações consomem `/api/v1`.
3. **Infraestrutura gerida, mas portável.** Usamos o Supabase hoje e podemos migrar para um VPS próprio sem reescrever código ([ADR-002](architecture-decisions/ADR-002-supabase-infraestrutura-portavel.md)).
4. **A UI adapta-se à plataforma; o comportamento não muda.**
5. **Offline e sincronização são requisitos de base,** não extras.

## 2. Visão geral

```text
┌──────────────────────────── CLIENTES ────────────────────────────┐
│  apps/web (Next.js, SSR+PWA)   apps/admin (Next.js)              │
│  apps/mobile (Expo)            apps/desktop (Tauri + Vite React) │
│  apps/civic (fase 2)           integrações parceiras             │
└──────────────┬──────────────────────────────┬────────────────────┘
               │ HTTPS /api/v1 (dados)        │ Auth / Realtime / Upload
               ▼                              │ (via adapters)
┌──────────────────────────────┐              │
│ apps/api  (Fastify + TS)     │              │
│ ─ validação (Zod)            │              │
│ ─ autorização RBAC           │              │
│ ─ regras de negócio          │              │
│ ─ sync, notificações, IA     │              │
│ ─ workers (pgmq / pg_cron)   │              │
└──────────────┬───────────────┘              │
               │ Prisma / SQL                 │
               ▼                              ▼
┌────────────────────────────── SUPABASE (hoje) ───────────────────┐
│ PostgreSQL (+pgvector, pg_cron, pgmq)  Auth (GoTrue)              │
│ Storage (S3)                            Realtime                  │
└───────────────────────────────────────────────────────────────────┘
      ⇣ migrável para VPS: Supabase self-hosted ou Postgres + MinIO + auth
```

Serviços externos: Belenios para votação vinculativa (`vote.republica.cv`, ADR-012), verificação de identidade (ADR-013), email transacional (SMTP, ex.: Resend), push (Expo Push, Web Push, notificações nativas do Tauri), fornecedores de IA (OpenAI, Anthropic, outros), observabilidade (Sentry).

## 3. Estrutura do monorepo

```text
republica/
├── apps/
│   ├── api/          Fastify: REST /api/v1, OpenAPI, workers      (ADR-003)
│   ├── web/          Next.js App Router: site público, PWA, SEO
│   ├── admin/        Next.js: painel da plataforma e CMS (só a equipa da plataforma, ADR-019)
│   ├── console/      Next.js: painel das organizações, perfil e equipa de cada base (ADR-019)
│   ├── mobile/       Expo + Expo Router                          (ADR-006)
│   ├── desktop/      Tauri 2 + Vite + React                       (ADR-005)
│   ├── civic/        consultas, assembleias e cabine de voto (fases 2 e 2B)  (ADR-012)
│   └── docs/         documentação pública (fase posterior)
├── packages/
│   ├── design-system/  tokens JSON → CSS vars, preset Tailwind, tema RN (ADR-008)
│   ├── ui/             componentes React DOM (web, admin, desktop)
│   ├── management/     ecrãs de gestão partilhados pelos painéis da plataforma e das organizações (ADR-019)
│   ├── mobile-ui/      componentes React Native
│   ├── desktop-ui/     sidebar, command palette, atalhos
│   ├── types/          tipos de domínio partilhados
│   ├── validation/     schemas Zod (fonte de tipos e validação)
│   ├── api-client/     cliente tipado da API (valida as respostas com os contratos)
│   ├── auth/           permissões RBAC e authorize() (ADR-004)
│   ├── database/       Prisma schema, migrações, seed DEMO
│   ├── offline/        motor de sincronização e fila offline     (ADR-007)
│   ├── localization/   textos da interface (pt-PT, en) e utilitários de idioma
│   ├── notifications/  tipos, preferências, adapters de canal
│   ├── search/         interface de pesquisa                     (ADR-010)
│   ├── ai/             interface provider-agnostic e RAG         (ADR-009)
│   ├── analytics/      eventos sem dados pessoais
│   ├── deep-links/     mapa de rotas partilhado
│   ├── geo/            mapa de Cabo Verde (ilhas e concelhos, Natural Earth), sem terceiros
│   ├── identity/       adapter de verificação de identidade (KYC)   (ADR-013)
│   ├── feature-flags/  avaliação de flags
│   └── config/         tsconfig, eslint, variáveis de ambiente
├── infrastructure/   configuração de deploy e self-hosting futuro
├── scripts/
├── tests/            e2e transversais
└── docs/
```

## 4. Estratégia de partilha de código

| Camada                   | Web            | Admin   | Desktop             | Mobile      |
| ------------------------ | -------------- | ------- | ------------------- | ----------- |
| Tipos, validação, regras | ✅ partilhado  | ✅      | ✅                  | ✅          |
| Cliente API e hooks      | ✅ partilhado  | ✅      | ✅                  | ✅          |
| Auth e RBAC (cliente)    | ✅ partilhado  | ✅      | ✅                  | ✅          |
| i18n, flags, analytics   | ✅ partilhado  | ✅      | ✅                  | ✅          |
| Motor de sync            | ✅ (IndexedDB) | —       | ✅ (SQLite)         | ✅ (SQLite) |
| Design tokens            | ✅ partilhado  | ✅      | ✅                  | ✅          |
| Componentes              | `ui`           | `ui`    | `ui` + `desktop-ui` | `mobile-ui` |
| Routing e ecrãs          | próprio        | próprio | próprio             | próprio     |

O mobile tem componentes próprios porque React Native não usa DOM. Partilha tokens, hooks e lógica, por isso o comportamento é idêntico.

## 5. Arquitetura de informação

Navegação principal, igual em todas as plataformas:
Início · Ideias · Propostas · Ágora · Participar · Território · Dados · Media · Transparência · Perfil.

| Plataforma    | Navegação                                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web ≥ 1024 px | Sidebar navy persistente + barra superior (pesquisa, notificações, avatar), breadcrumbs, footer ([ADR-011](architecture-decisions/ADR-011-identidade-visual-navegacao.md)) |
| Web < 1024 px | Barra superior compacta + barra inferior + drawer                                                                                                                          |
| Mobile        | 5 tabs (Início, Propostas, Ágora, Pesquisa, Perfil) + menu "Mais"                                                                                                          |
| Desktop       | Sidebar persistente, command palette (Ctrl/Cmd+K), atalhos                                                                                                                 |

## 6. Fluxos críticos

- **Leitura pública:** a web serve SSR/SSG sem login. As apps abrem os mesmos conteúdos por deep link.
- **Escrita:** cliente → validação local (Zod) → fila offline com chave de idempotência → API valida e autoriza → Postgres → evento → notificações e sync para os outros dispositivos.
- **Autenticação:** cliente → adapter `packages/auth` → Supabase Auth → JWT → a API verifica o JWT e carrega papéis e permissões da nossa base de dados.

## 7. Decisões de contexto (2026-10-11)

| Tema                   | Decisão                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| País e contexto legal  | **Cabo Verde.** Lei de proteção de dados pessoais de Cabo Verde (autoridade: CNPD) + RGPD para utilizadores da diáspora na UE |
| Hierarquia territorial | Nacional → Ilha → Concelho (município) → Freguesia → Núcleo local; Diáspora → País → Comunidade                               |
| Hosting                | **Vercel** (web e admin) + **Railway** (API em Docker). Ver [deployment.md](deployment.md)                                    |
| Erros e crashes        | **Sentry** (web, API, mobile, desktop)                                                                                        |
| Repositório            | GitHub público (`republica-cv/republica`)                                                                                     |
| Domínio                | **republica.cv** (ver [deployment.md](deployment.md#domínios))                                                                |

## 8. Questões em aberto

| Questão                                                                              | Impacto                          |
| ------------------------------------------------------------------------------------ | -------------------------------- |
| Logótipo oficial em SVG (existe versão simplificada provisória em `docs/brand/svg/`) | Favicon, ícones das apps, splash |
| Imagens finais (paisagens de Cabo Verde, pessoas)                                    | Hero, cartões                    |
| Variante e ortografia do Kriolu                                                      | Localização                      |
| Conteúdo oficial (manifesto, programa)                                               | Homepage, Movimento, IA          |
