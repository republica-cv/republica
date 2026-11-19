# Roadmap técnico

Abordagem: **fatias verticais**. Cada fase entrega funcionalidades completas, de produção, em todas as plataformas onde se aplicam. Não se avança com fases inteiras a meio.

No fim de cada fase corre-se a verificação da secção 61 da [especificação](specification.md#61-ordem-de-execução): testes, TypeScript, acessibilidade, responsividade, segurança, performance, sincronização, offline e consistência entre plataformas.

## Fase 1 — Foundation multiplataforma

| #       | Entrega                                                                                                   | Critério de pronto                                               |
| ------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| ✅ 1.1  | Monorepo (pnpm + Turborepo, TS strict, ESLint, Prettier, Vitest), git, `.env.example`                     | `pnpm build`, `lint`, `typecheck` e `test` passam                |
| ✅ 1.2  | Design system: tokens, temas claro e escuro, tipografia, componentes base                                 | Página de tokens visível na web e no mobile                      |
| ✅ 1.3  | Base de dados: projeto Supabase, schema da Fase 1, migrações Prisma, seed DEMO                            | `pnpm db:migrate && pnpm db:seed` funcionam                      |
| ✅ 1.4  | API `/api/v1`: erros, paginação, rate limit, `/health`, `/ready`, OpenAPI                                 | Testes de integração verdes                                      |
| ✅ 1.5  | Autenticação e RBAC: registo, login, MFA, sessões, dispositivos, revogação remota                         | Testes de permissões para os 11 papéis                           |
| ✅ 1.6  | Web: homepage, navegação, i18n, SEO, acessibilidade                                                       | Lighthouse ≥ 90; axe sem erros                                   |
| ✅ 1.6b | Idiomas: seletor em dois grupos, tradução automática (Google) com cache e limite, base do Kriolu          | Testes E2E de idiomas; aviso e `noindex` nas páginas automáticas |
| ✅ 1.7  | CMS básico no admin + Propostas, Notícias e Documentos                                                    | Criar → publicar → ver, nas três entidades                       |
| ✅ 1.7a | Web: páginas públicas de propostas (filtros), media e documentos                                          | E2E com axe; HTML cru nunca interpretado                         |
| ✅ 1.7b | Login na web com MFA (TOTP), recuperação de password, perfil e sessões                                    | Papel administrativo sem MFA é obrigado a ativá-lo; E2E          |
| ✅ 1.7c | API do CMS: criar, editar, rever e publicar, com versões e auditoria                                      | Testes de permissões e de estados                                |
| ✅ 1.7d | Painel (`apps/admin`): porta com sessão, MFA e permissões; início e listas com filtros                    | E2E da porta (MFA, sem acesso) e das listas; axe                 |
| ✅ 1.7e | Painel: criar e editar propostas, notícias e documentos; rever, publicar e arquivar                       | Criar → publicar → ver, nas três entidades                       |
| ✅ 1.7f | Ficheiros dos documentos: carregar e descarregar (Supabase Storage via API, URL assinado)                 | Ficheiro carregado no painel e descarregado no site              |
| ✅ 1.8  | PWA: manifest, service worker, fallback offline, indicador online/offline                                 | Instalável; conteúdo guardado abre sem rede                      |
| ✅ 1.9a | Mobile: 5 tabs, tema da marca, traduções, Início e Propostas (lista e detalhe), deep links `republica://` | Corre num telemóvel real (Expo Go)                               |
| ✅ 1.9b | Mobile: login com MFA e Perfil (tokens no armazenamento seguro)                                           | Login de ponta a ponta num telemóvel real                        |
| 1.9c    | Mobile: links universais `https://republica.cv/…` (depois da staging e das contas Apple/Google)           | Uma ligação do site abre a app                                   |
| 1.10a   | Desktop (Tauri): sidebar, command palette, Início e Propostas (lista + detalhe)                           | Instalador Windows gerado                                        |
| 1.10b   | Desktop: login com MFA (tokens no Credential Manager/keychain)                                            | Login de ponta a ponta na app instalada                          |
| 1.11    | Sincronização inicial: preferências e itens guardados                                                     | Guardar na web → aparece no mobile                               |
| 1.12    | Feature flags + pipelines GitHub Actions                                                                  | Merge bloqueado com testes a falhar                              |

### Pendentes registados durante a Fase 1

| Origem | Pendente                                                                                                                                                                                                                                                                         | Quando                     |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1.5    | Login com Google (credenciais Google Cloud) e Apple (conta Apple Developer)                                                                                                                                                                                                      | Quando as contas existirem |
| 1.6    | LCP em telemóvel (Lighthouse CI, 4G simulada): ~3,6 s vs meta 2,5 s; desempenho 0,89 (TBT já < 100 ms). O título é desenhado cedo; o atraso vem do arranque do React/Next antes do 1.º desenho. Próximo passo: medir com dados reais (Web Vitals) e avaliar menos JS no 1.º ecrã | Antes do lançamento        |
| 1.6    | Rever a tradução inglesa (rascunho)                                                                                                                                                                                                                                              | Antes do lançamento        |
| 1.6b   | Chave da Google Cloud Translation API (`GOOGLE_TRANSLATE_API_KEY`), restrita a essa API                                                                                                                                                                                          | Antes do staging (1.12)    |
| 1.7b   | Registo público de contas (com Turnstile) e confirmação de email                                                                                                                                                                                                                 | Fase 2 (fluxo de membros)  |
| 1.7b   | Limite de tentativas de login por IP + email no nosso lado (o Supabase vê o IP do servidor)                                                                                                                                                                                      | Antes do lançamento        |
| 1.7b   | Códigos de recuperação do MFA e desativar/trocar o fator                                                                                                                                                                                                                         | Antes do lançamento        |
| 1.6    | Substituir imagens temporárias (`public/images/temp/CREDITS.md`)                                                                                                                                                                                                                 | Antes do lançamento        |
| 1.12   | Proteção do `main` (merge só com **CI verde**): correr `scripts/github/protect-main.sh`. Exige GitHub Pro em repositório privado                                                                                                                                                 | Quando houver GitHub Pro   |

## Fase 2 — Participação

Ágora (debates, grupos), comentários, consultas, polls, eventos e agenda, voluntariado com matching, fluxo de membros, notificações (email, push, internas), deep links completos, partilha nativa, moderação híbrida, `apps/civic`.

Inclui os níveis 1 a 3 de voto: apoios, sondagens e consultas ([voting.md](voting.md)).

## Fase 2B — Votação vinculativa

Nível 4 de voto com Belenios e verificação de identidade (ADR-012, ADR-013). Ordem:

1. parecer jurídico;
2. spike Belenios;
3. verificação de identidade;
4. eleições e caderno eleitoral;
5. comissão, guardiões e chaves;
6. cabine de voto no `apps/civic`;
7. resultados verificáveis;
8. testes de carga e pentest externo;
9. eleição piloto não vinculativa;
10. primeira votação vinculativa.

Plano detalhado em [voting.md](voting.md#plano-de-execução).

## Fase 3 — Transparência e dados

Finanças (receitas, despesas, doações, fornecedores), Observatório (datasets e indicadores com fonte), dashboards, exportação (CSV, PDF), offline para relatórios guardados, Território e Diáspora.

## Fase 4 — IA

Ingestão de documentos oficiais, embeddings em pgvector, Assistente da República com citações, pesquisa semântica, resumos, sincronização de conversas, controlos de privacidade.

## Fase 5 — Mobile e desktop completos

Biometria, push completo, offline avançado, upload de media, calendário do dispositivo, auto-updates no Tauri, assinatura e notarização, publicação nas lojas.

## Fase 6 — Escala

Observabilidade completa, CDN, Redis, Meilisearch, filas dedicadas, segurança avançada, disaster recovery, testes de carga, avaliação da migração para VPS ([ADR-002](architecture-decisions/ADR-002-supabase-infraestrutura-portavel.md)).

## Dependências externas por fase

| Fase     | Necessário                                                                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Conta Supabase (Free), conta GitHub                                                                                                                                                |
| 2        | Fornecedor de email (SMTP) com DNS de `republica.cv` (SPF, DKIM, DMARC)                                                                                                            |
| 2B       | Jurista (parecer sobre voto eletrónico); fornecedor de verificação de identidade (custo por verificação); alojamento do Belenios; pentest externo; guardiões da comissão eleitoral |
| 4        | Chave de API de pelo menos um fornecedor de IA; documentos oficiais                                                                                                                |
| 5        | Apple Developer (99 USD/ano), Google Play (25 USD), certificado de assinatura Windows, conta Expo                                                                                  |
| Produção | Supabase Pro (desde 25 USD/mês), hosting web e API                                                                                                                                 |
