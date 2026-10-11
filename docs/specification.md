# REPÚBLICA — Especificação original do produto

> Documento-fonte entregue pelo fundador do projeto (2026-10-11). É a referência de requisitos.
> Decisões técnicas que ajustam esta especificação estão registadas em [`architecture-decisions/`](architecture-decisions/README.md) e prevalecem sobre o texto abaixo quando houver diferença (ex.: Supabase Auth em vez de Auth.js, ver ADR-004).

---

## 0. Instrução principal

Atua como uma equipa sénior multidisciplinar: Software Architect, Product Manager, UX/UI Designer, Frontend Engineer, Backend Engineer, Mobile Engineer, Desktop Engineer, DevOps Engineer, Cybersecurity Engineer, Database Architect, AI Engineer, Accessibility Specialist, SEO Specialist, Performance Engineer, Political/Civic Platform UX Specialist, Cross-Platform Application Architect.

Objetivo: conceber e implementar uma plataforma digital multiplataforma chamada **REPÚBLICA** — um **superapp cívico, político, informativo e participativo**, acessível através de:

- aplicação web responsiva;
- Progressive Web App;
- aplicação mobile para iOS e Android;
- aplicação desktop para Windows, macOS e Linux;
- experiência mobile web;
- APIs públicas e privadas;
- módulos incorporáveis em websites e aplicações parceiras.

A plataforma representa um movimento político/cívico moderno, libertário, evolucionário, democrático, tecnológico e orientado para a construção de uma República mais livre, eficiente, transparente, descentralizada, próspera e preparada para o futuro.

NÃO construir apenas um website institucional. Construir:

> PLATAFORMA DIGITAL DE MOVIMENTO + ÁGORA CÍVICA + PORTAL DE PROPOSTAS + CENTRO DE CONHECIMENTO + INFRAESTRUTURA DE PARTICIPAÇÃO + SUPERAPP MULTIPLATAFORMA.

O sistema nasce como MVP funcional, com arquitetura sólida para evoluir para uma plataforma nacional de grande escala, com experiência consistente em web, mobile, desktop e futuras plataformas.

---

## 1. Princípios filosóficos do produto

Liberdade individual · Soberania cidadã · Estado de Direito · Democracia · Responsabilidade individual · Responsabilidade intergeracional · Descentralização · Subsidiariedade · Transparência · Meritocracia · Ciência · Educação · Tecnologia · Inovação · Empreendedorismo · Prosperidade · Sustentabilidade · Inclusão · Eficiência institucional · Liberdade de expressão · Privacidade · Participação cívica · Interoperabilidade · Acesso multiplataforma · Continuidade da experiência entre dispositivos.

Não utilizar estética autoritária, militarista, extremista ou baseada em culto de personalidade.

A comunicação deve transmitir: **LIBERDADE + INTELIGÊNCIA + FUTURO + HUMANIDADE + REPÚBLICA.**

---

## 2. Visão do produto

A REPÚBLICA responde a quatro perguntas:

1. Quem somos?
2. O que defendemos?
3. O que queremos transformar?
4. Como o cidadão pode participar?

Jornada do cidadão: VISITANTE → PARTICIPANTE → MEMBRO → COLABORADOR → VOLUNTÁRIO → PROPOSITOR → LÍDER LOCAL.

Experiência contínua entre Web ↔ PWA ↔ iOS ↔ Android ↔ Windows ↔ macOS ↔ Linux. O utilizador pode iniciar uma ação num dispositivo e continuar noutro, mantendo: sessão, preferências, notificações, progresso, propostas guardadas, debates, eventos, documentos, histórico de participação, estado de onboarding, definições de acessibilidade, idioma, consentimentos.

---

## 3. Princípio de design

Identidade visual: high-tech, futurista, institucional, premium, cinematográfica, orgânica, dinâmica, humana, minimalista, sofisticada, consistente em todas as plataformas.

Evitar: website político genérico; excesso de bandeiras; excesso de vermelho; estética partidária convencional; interfaces antigas; excesso de texto; dashboards confusos; excesso de neon; estética cyberpunk; aparência corporativa fria; diferenças visuais injustificadas entre web, mobile e desktop.

Referência conceptual: FUTURE REPUBLIC + CIVIC TECHNOLOGY + DIGITAL DEMOCRACY + PREMIUM EDITORIAL DESIGN + SMART CITY + ARCHITECTURAL FUTURISM + CROSS-PLATFORM SUPERAPP EXPERIENCE.

---

## 4. Design System multiplataforma

Design System centralizado com: tokens de cor, tipografia, espaçamento, raio, elevação, movimento; componentes web, mobile e desktop; padrões de navegação; estados de interação; regras de acessibilidade; documentação visual e técnica.

**Cores** — Base: Deep Navy, Midnight, Graphite, White, Silver. Acentos: Metallic Gold, Electric Blue, Cyan discreto, Green orgânico. Sem cores excessivamente saturadas.

**Tipografia** — Heading: Space Grotesk / Sora / Manrope. Body: Inter / Geist. Serif editorial opcional: Cormorant Garamond / Playfair Display.

**Tokens:**

```text
--color-bg-primary --color-bg-secondary --color-surface
--color-text-primary --color-text-secondary
--color-accent --color-accent-secondary --color-border
--color-success --color-warning --color-danger
--font-heading --font-body --font-editorial
--space-1 --space-2 --space-3 --space-4 --space-6 --space-8 --space-12 --space-16
--radius-sm --radius-md --radius-lg --radius-xl
--shadow-sm --shadow-md --shadow-lg
--motion-fast --motion-normal --motion-slow
```

Os tokens devem ser partilhados entre web, mobile e desktop sempre que tecnicamente possível.

---

## 5. Stack tecnológica multiplataforma

- **Web:** Next.js + TypeScript; Tailwind CSS + shadcn/ui; Framer Motion; Lucide; PWA (Service Worker + Web App Manifest).
- **Mobile:** React Native + Expo; Expo Application Services (builds, distribuição, atualizações). Suportar iOS, Android, vários tamanhos de ecrã, modo claro/escuro, acessibilidade nativa, push, deep links, universal links, app links, offline básico.
- **Desktop:** Tauri + React + TypeScript (Windows, macOS, Linux). Reutilizar design tokens, componentes partilháveis, autenticação, API, tipos, validações, lógica de negócio, notificações, pesquisa, sincronização.
- **Backend:** Node.js + TypeScript; REST (GraphQL futuro); PostgreSQL; Prisma; Auth.js ou equivalente seguro; storage S3-compatible; Redis; OpenSearch/Meilisearch; IA provider-agnostic (OpenAI, Anthropic, outros); Docker; GitHub Actions.
- **Testes:** Vitest, Playwright, React Testing Library, Detox ou equivalente (mobile), testes de integração Tauri (desktop).

---

## 6. Arquitetura de aplicações

Monorepo (Turborepo ou equivalente):

```text
republica/
├── apps/      web, mobile, desktop, admin, civic, docs
├── packages/  ui, design-system, mobile-ui, desktop-ui, database, auth, api, ai, search,
│              config, types, validation, localization, notifications, analytics,
│              offline, deep-links, feature-flags
├── infrastructure/
├── docs/
├── scripts/
└── tests/
```

- `apps/web` — web pública, responsiva, indexável, compatível com PWA.
- `apps/mobile` — app nativa iOS e Android.
- `apps/desktop` — app Tauri para Windows, macOS e Linux.
- `apps/admin` — painel administrativo web.
- `apps/civic` — shell especializado para consultas, assembleias e participação avançada.
- `apps/docs` — documentação pública e técnica.

---

## 7. Estratégia de reutilização

Uma fonte de verdade para: tipos, validações, regras de negócio, autenticação, autorização, API, design tokens, localização, analytics, notificações, sincronização, feature flags.

Não duplicar lógica entre web, mobile, desktop, admin e civic. Separar: UI específica da plataforma + lógica de negócio partilhada + serviços partilhados + API centralizada. A interface adapta-se; o comportamento funcional permanece consistente.

---

## 8. Navegação multiplataforma

- **Web:** navbar superior, navegação contextual, breadcrumbs, pesquisa global, menu responsivo, footer completo.
- **Mobile:** bottom tabs, stack, drawers, sheets, ações rápidas, gestos quando apropriado.
- **Desktop:** sidebar persistente, command palette, atalhos de teclado, múltiplas áreas de trabalho, modais adaptados, navegação por teclado, notificações nativas.

Estrutura principal: Início · Ideias · Propostas · Ágora · Participar · Território · Dados · Media · Transparência · Perfil. A navegação adapta-se ao espaço disponível sem alterar a arquitetura de informação.

---

## 9. Páginas principais — Homepage

Hero monumental "REPÚBLICA", subheadline "Liberdade. Evolução. Prosperidade.", CTAs "Conheça a nossa visão" e "Participe".

Secções: manifesto, princípios, propostas, visão 2050, participação, dados, transparência, agenda, notícias.

A homepage funciona como página web, ecrã inicial da PWA, da app mobile e da app desktop.

## 10. O Movimento

`/movimento` com `/manifesto`, `/principios`, `/historia`, `/lideranca`, `/estrutura`, `/codigo-etica`. Disponível em web, mobile, desktop e offline para documentos guardados.

## 11. Visão

`/visao` com `/republica`, `/economia`, `/educacao`, `/saude`, `/tecnologia`, `/energia`, `/ambiente`, `/agricultura`, `/turismo`, `/justica`, `/juventude`, `/diaspora`, `/futuro-2050`.

## 12. Propostas

Campos: Título, Resumo, Problema, Diagnóstico, Objetivo, Solução, Beneficiários, Custo estimado, Fonte de financiamento, Prazo, Indicadores, Documentos, Fontes, Autor, Data, Estado, Histórico de versões, Comentários, Participação.

Estados: Draft · Em revisão · Pública · Em consulta · Aprovada · Implementação · Concluída · Arquivada.

Filtros: sector, município, prioridade, estado, custo, prazo.

Permitir: guardar, partilhar, comentar, acompanhar atualizações, receber notificações, consultar histórico, participar em consultas, ver offline quando guardada.

## 13. Ágora

Rotas: `/agora`, `/agora/debates`, `/agora/propostas`, `/agora/consultas`, `/agora/polls`, `/agora/grupos`.

Funcionalidades: publicar, comentar, votar, responder, seguir, denunciar, moderar, pesquisar, guardar, partilhar, notificações, sincronização entre dispositivos.

Reputação não financeira (Participação, Contribuição, Conhecimento, Colaboração, Liderança comunitária). A reputação não se converte em poder político automático.

## 14. Perfil do cidadão

`/perfil` — dashboard "Olá, [nome]" com Participação: Propostas, Consultas, Debates, Eventos, Voluntariado, Grupos, Guardados, Atividade, Notificações.

Permitir: editar perfil, gerir privacidade, apagar conta, exportar dados, gerir notificações, consentimentos, dispositivos, terminar sessões remotamente, configurar sincronização, tema (claro/escuro/sistema), acessibilidade, idioma, dados offline.

Nunca recolher informação política sensível desnecessária.

## 15. Voluntariado

`/participar/voluntario`. Áreas: comunicação, design, tecnologia, investigação, jurídico, eventos, audiovisual, organização, tradução, educação, comunidade.

Matching: competências + interesses + localização aproximada + disponibilidade = oportunidades adequadas. Nunca expor localização exata. Acesso por web, mobile, desktop, notificações, calendário, sincronização de tarefas.

## 16. Membros

`/participar/membro`. Fluxo: Landing → explicação → benefícios → princípios → formulário → confirmação → onboarding. Consentimento explícito. Onboarding consistente entre plataformas e retomável noutro dispositivo.

## 17. Transparência

`/transparencia`. Dashboard: Receitas, Despesas, Doações, Contratos, Fornecedores, Eventos, Relatórios, Auditorias.

Cada entrada: Data, Categoria, Valor, Origem/Destino, Documento, Descrição, Estado. Gráficos e tabelas responsivos; exportação, partilha, download, consulta offline de relatórios guardados, notificações de novas publicações.

## 18. Centro de Dados — Observatório da República

`/dados`. Indicadores: população, emprego, desemprego, inflação, dívida, orçamento, educação, saúde, habitação, energia, água, agricultura, pesca, turismo, produtividade, ambiente.

Cada indicador: Valor atual, Histórico, Fonte, Data, Metodologia, Última atualização. **Nunca apresentar números sem fonte.** Visualizações adaptadas a desktop, tablet, mobile, leitores de ecrã, impressão e exportação.

## 19. Documentos

`/documentos`. Categorias: manifesto, estatutos, programa, propostas, relatórios, estudos, legislação, discursos, documentos eleitorais, transparência.

Funcionalidades: pesquisa, filtros, preview, download, versão, data, autor, tags, guardar offline, sincronizar leitura, partilhar, exportar.

## 20. Media

`/media` com `/noticias`, `/artigos`, `/videos`, `/podcast`, `/discursos`, `/galeria`. CMS editorial. Reprodução em web/mobile/desktop, downloads autorizados, segundo plano quando apropriado, notificações, legendas, transcrições, acessibilidade multimédia.

## 21. Agenda

`/agenda`. Calendário, eventos, localização, inscrição, capacidade, transmissão, lembrete, adicionar ao calendário do dispositivo, push, sincronização, offline para eventos inscritos.

## 22. Território

`/territorio`. Hierarquia: Nacional → Região/Ilha → Município → Freguesia → Núcleo local. Cada núcleo: descrição, equipa, eventos, propostas, contactos, atividades. Mapas responsivos e acessíveis. Não expor localização sensível de membros ou voluntários.

## 23. Diáspora

`/diaspora`. Comunidades por país, eventos, participação, propostas, comunicação, voluntariado, informação institucional. Adaptado a fusos horários, idiomas e dispositivos.

## 24. Assistente IA — Assistente da República

Chat em web, PWA, mobile e desktop. Exemplos: "Qual é a posição sobre impostos?", "Quais são as propostas para educação?", "O que está previsto para o meu município?", "Onde posso encontrar o programa?".

Responde **apenas** com base em manifesto, programa, propostas, documentos oficiais e dados aprovados (RAG). Cada resposta: Resposta → Fontes → Documento → Data. A IA não inventa posições políticas. Sem resposta: *"Não encontrei uma posição oficial documentada sobre esta questão."* Histórico sincronizado entre dispositivos, respeitando privacidade, consentimento e eliminação.

## 25. Admin Panel

`/admin`. Dashboard: Utilizadores, Membros, Propostas, Comentários, Eventos, Notícias, Documentos, Doações, Finanças, Voluntários, Relatórios, AI, Moderation, Analytics, Dispositivos, Sincronização, Feature Flags.

## 26. RBAC

Papéis: `SUPER_ADMIN`, `ADMIN`, `EDITOR`, `MODERATOR`, `ANALYST`, `FINANCE`, `REGIONAL_ADMIN`, `LOCAL_COORDINATOR`, `VOLUNTEER`, `MEMBER`, `USER`. Permissões específicas por papel, sempre verificadas no backend, consistentes em web, mobile, desktop, admin, APIs e integrações.

## 27. Moderação

Denúncia, bloqueio, suspensão, revisão, histórico, auditoria. Categorias: spam, assédio, ameaça, discurso de ódio, desinformação, conteúdo ilegal, fora do tema. Sistema híbrido IA + humano; nenhuma decisão sensível depende exclusivamente de IA. Ferramentas em web e desktop; mobile para ações urgentes autorizadas.

## 28. Segurança

HTTPS, CSP, HSTS, CSRF, XSS, SQL injection, rate limiting, bot protection, secure cookies, MFA, password hashing, secret management, audit logs, backup automático, disaster recovery, secure deep links, proteção contra apps não oficiais, validação de origem, proteção de tokens, revogação de sessões, deteção de dispositivos suspeitos. Referência OWASP. Threat model para web, mobile, desktop, APIs, notificações, sincronização, armazenamento offline, deep links, atualizações.

## 29. Privacidade

Privacy by Design: minimização, consentimento, acesso, correção, eliminação, portabilidade, retenção, exportação, cookies, consent management, dispositivos, eliminação de dados offline, controlo de sincronização, transparência sobre analytics, controlo de notificações, revogação de sessões. Páginas: `/privacidade`, `/termos`, `/cookies`, `/acessibilidade`, `/transparencia`. Sem microtargeting político invasivo.

## 30. Acessibilidade

Meta WCAG 2.2 AA: teclado, ARIA, leitores de ecrã, focus, contraste, alt text, legendas, reduced motion, fonte ajustável, VoiceOver, TalkBack, teclado no desktop, áreas de toque adequadas, feedback não dependente só de cor, orientação vertical/horizontal.

## 31. Internacionalização

Português PT, Português BR, Kriolu, Inglês, Francês, Espanhol. Nunca hardcode strings. i18n em web, mobile, desktop, notificações, emails, offline, erros, validações e assistente IA.

## 32. SEO

Metadata, OpenGraph, Twitter Cards, sitemap, robots, canonical, Schema.org, breadcrumbs, HTML semântico, URLs estáveis, SSR, páginas públicas sem login. Mobile e desktop usam deep links para abrir conteúdos na app instalada.

## 33. Performance

Web: LCP < 2.5s, CLS < 0.1, INP < 200ms. Mobile/desktop: arranque rápido, baixo consumo de memória e bateria, carregamento progressivo, resposta imediata, sync em segundo plano controlada. Técnicas: lazy loading, otimização de imagens, CDN, caching, code splitting, SSR, SSG, virtualização de listas, compressão, prefetch seletivo, cache offline, sync incremental.

## 34. PWA

Instalação, offline básico, cache, push, ícone, splash, manifest, background sync, atualização controlada, fallback offline, sincronização de ações pendentes, indicação clara online/offline. Nunca ocultar que está offline.

## 35. Mobile

React Native + Expo, reutilizando tokens, tipos, validações, API, auth, lógica, localização, analytics, notificações, deep links, feature flags. Implementar: login, registo, biometria opcional, push, deep/universal/app links, sincronização, cache local, offline básico, upload de documentos e media, partilha nativa, calendário, acessibilidade nativa.

## 36. Desktop

Tauri (Windows, macOS, Linux): instalação nativa, atualizações seguras, notificações nativas, atalhos, command palette, sidebar persistente, pesquisa global, drag and drop, links internos, deep links, offline, sincronização, sessão, clipboard, exportação de documentos, múltiplos tamanhos de janela, modo compacto, modo apresentação. Leve, seguro, sem dependência de funcionalidades exclusivas de um SO.

## 37. Sincronização entre dispositivos

Sincronizar (quando autorizado): sessão, perfil, preferências, idioma, tema, acessibilidade, propostas e documentos guardados, histórico de leitura, notificações, eventos inscritos, atividade, conversas IA, rascunhos, onboarding. Implementar: sync incremental, resolução de conflitos, timestamps, versionamento, filas offline, retry com backoff, idempotência, indicação de estado, eliminação segura de dados locais.

## 38. Notificações

Canais: email, push, internas, web, mobile, desktop. Eventos: nova proposta, comentário, consulta, evento, atualização de documento, notícia, atividade local, mudança de estado de proposta, resposta a participação, atualização do assistente IA, alerta de segurança, sessão num novo dispositivo. Preferências por utilizador; desativação por categoria.

## 39. Pesquisa global

"Pesquisar na República..." — propostas, documentos, notícias, eventos, pessoas, municípios, dados, debates, guardados, conversas autorizadas, grupos, núcleos. Consistente em web/mobile/desktop; offline limitado a conteúdos guardados. Desktop: command palette com atalho.

## 40. Analytics

Métricas: visitantes, conversão, inscrições, participação, propostas, downloads, eventos, origem de tráfego, uso por plataforma, erros, performance, retenção, sincronização, uso offline. Sem microtargeting político invasivo; sem dados desnecessários sobre comportamento político individual.

## 41. CMS

Entidades: Page, Post, Proposal, Document, Event, Person, Organization, Region, Municipality, Poll, Consultation, Media, Dataset, Notification, FAQ, AIKnowledgeSource. Campos comuns: ID, slug, título, descrição, status, autor, createdAt, updatedAt, publishedAt, version, localization, visibility, permissions.

## 42. Database

PostgreSQL. Tabelas: users, profiles, roles, permissions, memberships, volunteers, proposals, proposal_versions, comments, votes, polls, consultations, events, event_registrations, posts, media, documents, document_versions, datasets, indicators, organizations, regions, municipalities, local_chapters, donations, expenses, suppliers, notifications, notification_preferences, audit_logs, reports, ai_conversations, ai_sources, devices, sessions, user_preferences, offline_sync_operations, saved_items, reading_progress, feature_flags. UUID, indexes adequados, sem dados sensíveis desnecessários, versionamento e auditoria em entidades críticas.

## 43. API

`/api/v1` com `/auth`, `/users`, `/members`, `/proposals`, `/comments`, `/polls`, `/consultations`, `/events`, `/posts`, `/documents`, `/datasets`, `/finance`, `/volunteers`, `/notifications`, `/ai`, `/devices`, `/sync`, `/admin`. Validação, autorização, rate limiting, logging, erros consistentes, idempotency keys, paginação, filtros, ordenação, versionamento, observabilidade. Consumível por web, mobile, desktop, admin, integrações autorizadas e apps parceiras.

## 44. Testes

- **Unit:** services, validation, permissions, cálculos, sincronização, conflitos, notificações, regras de negócio.
- **Integração:** API, database, auth, storage, search, notificações, sincronização, offline queue.
- **E2E:** (1) criar conta; (2) login na web; (3) continuar sessão no mobile; (4) tornar-se membro; (5) participar numa consulta; (6) criar proposta; (7) comentar; (8) inscrever-se num evento; (9) pesquisar documento; (10) utilizar IA; (11) guardar conteúdo offline; (12) sincronizar ação offline; (13) instalar PWA; (14) instalar app desktop; (15) receber notificação; (16) terminar sessão remotamente; (17) exportar dados; (18) apagar conta.
- **Multiplataforma:** web desktop, web mobile, PWA, iOS, Android, Windows, macOS, Linux.

## 45. CI/CD

GitHub Actions: push → lint → typecheck → unit → build web → build mobile → build desktop → security scan → integração → e2e → validação de artefactos → deploy. Nunca merge para produção com testes críticos a falhar. Pipelines separados para web, mobile, desktop, backend, packages, infraestrutura.

## 46. Distribuição e releases

Web hosting, PWA, App Store, Google Play, Microsoft Store, notarização macOS, pacotes Linux, distribuição direta controlada, atualizações automáticas seguras. SemVer, changelog, canais (beta, staging, production), rollback, feature flags, migrações compatíveis.

## 47. Documentação

`docs/`: architecture, setup, database, api, security, deployment, contributing, design-system, ai, roadmap, mobile, desktop, pwa, synchronization, accessibility, localization, `architecture-decisions/`.

## 48. .env

`.env.example`. Nunca API keys, passwords, secrets ou tokens no código. Configurações separadas para development, test, staging, production.

## 49. Seed data

10 propostas, 10 notícias, 5 eventos, 10 documentos, 5 municípios, 10 indicadores, 5 utilizadores com diferentes roles, 3 dispositivos por utilizador demo, exemplos de sync offline, notificações e conteúdos guardados. Tudo claramente identificado como **DEMO**.

## 50. Landing experience

```text
REPÚBLICA
LIBERDADE.
EVOLUÇÃO.
PROSPERIDADE.
O futuro pertence a quem o constrói.
[CONHECER A VISÃO]  [PARTICIPAR]
```

Background: cidade futurista + arquitetura monumental + natureza + cidadãos + horizonte luminoso. Parallax subtil sem prejudicar performance. Adaptado a rato, toque, teclado, leitores de ecrã, ecrãs pequenos, ultrawide e reduced motion.

## 51. Componentes UI

Navbar, Sidebar, BottomTabBar, Hero, Footer, Button, Card, ProposalCard, NewsCard, EventCard, PersonCard, StatCard, DataChart, Timeline, Search, CommandPalette, Filter, Modal, Drawer, BottomSheet, Toast, Tabs, Accordion, DataTable, Pagination, Avatar, Badge, Breadcrumb, EmptyState, LoadingState, ErrorState, OfflineState, SyncStatus, NotificationCenter, DeviceManager, DocumentViewer, MediaPlayer, ChatInterface, ShareSheet, PermissionGate. Variantes web, mobile e desktop com a mesma linguagem visual e funcional.

## 52. Design responsivo

Breakpoints: mobile, tablet, desktop, large desktop, ultrawide. Mobile não é versão reduzida do desktop — reprojetar hierarquia. Desktop: área maior, sidebar, atalhos, command palette, tabelas avançadas, múltiplas colunas, drag and drop. Mobile: leitura, ações rápidas, navegação inferior, gestos, notificações, uso com uma mão, baixo consumo de dados.

## 53. Microinterações

Hover, focus, press, transitions, loading, skeleton, sucesso, erro, sincronização, offline, online, atualização disponível, confirmação de ações. Movimento elegante, rápido e discreto; nunca excessivo.

## 54. Arquitetura de conteúdo

REPÚBLICA → IDEIAS, PROPOSTAS, PESSOAS, PARTICIPAÇÃO, TERRITÓRIO, DADOS, MEDIA, TRANSPARÊNCIA. Preservada em web, mobile, desktop, pesquisa, notificações, deep links e assistente IA.

## 55. Princípio editorial

Toda afirmação factual importante liga-se a fonte, documento, dado, metodologia e data. Separar claramente OPINIÃO vs. PROPOSTA vs. DADO vs. FACTO vs. POSIÇÃO OFICIAL.

## 56. Neutralidade técnica

Não implementar: dark patterns, manipulação emocional, falsas contagens, urgência artificial, desinformação, microtargeting invasivo, perfis psicológicos secretos, notificações excessivas, dependência artificial, bloqueio injustificado de exportação de dados.

## 57. Escalabilidade

1.000 → 10.000 → 100.000 → 1.000.000+ utilizadores. Caching, CDN, indexing, queues, horizontal scaling, workers, object storage, observabilidade, sync distribuída, rate limiting, particionamento, processamento assíncrono, distribuição de notificações.

## 58. Observabilidade

Logs, métricas, traces, health checks, uptime, error tracking, crash reporting mobile e desktop, monitorização de sync, notificações, builds e APIs. Endpoints `/health` e `/ready`.

## 59. Futuro

Votação interna, assembleias digitais, delegação de participação, mapas eleitorais, app de campanha, voluntários, marketplace de serviços cívicos, cursos, academia política, observatório económico, API pública, open data, integração com sistemas públicos, identidade digital, tradução automática, IA multimodal, widgets incorporáveis, calendários, plataformas de comunicação, realidade aumentada, smart TV, voz, quiosques públicos, dispositivos de baixo custo, SMS e USSD.

## 60. Roadmap

1. **Foundation multiplataforma** — monorepo, design system, database, auth, API, homepage, CMS básico, propostas, notícias, documentos, PWA base, shell mobile, shell desktop, sync inicial, feature flags.
2. **Participação** — Ágora, comentários, consultas, polls, eventos, voluntariado, membros, notificações, deep links, partilha nativa.
3. **Transparência** — finanças, datasets, observatório, dashboards, exportação, offline para guardados.
4. **IA** — RAG, Assistente, pesquisa semântica, resumo de documentos, sync de conversas, controlos de privacidade.
5. **Mobile e desktop completos** — push, offline, auth integrada, biometria, Tauri, notificações nativas, command palette, auto-updates, lojas.
6. **Escala** — observabilidade, CDN, queues, caching, segurança avançada, sync distribuída, DR, custos, testes de carga.

## 61. Ordem de execução

1 analisar requisitos · 2 inspecionar ambiente · 3 propor arquitetura · 4 monorepo · 5 design system · 6 database · 7 autenticação · 8 API · 9 sincronização · 10 homepage · 11 CMS · 12 propostas · 13 notícias · 14 documentos · 15 PWA · 16 shell mobile · 17 shell desktop · 18 Ágora · 19 eventos · 20 membros · 21 transparência · 22 dados · 23 notificações · 24 IA · 25 offline · 26 deep links · 27 distribuição mobile · 28 distribuição desktop · 29 testar plataformas · 30 auditar segurança · 31 otimizar · 32 documentar · 33 deployment.

Após cada fase: testes, correção de erros, TypeScript, acessibilidade, responsividade, segurança, performance, sincronização, offline, consistência entre plataformas.

## 62. Regras para o Claude Code

Antes de alterar código: analisar o repositório; identificar arquitetura e plataformas existentes; não destruir funcionalidades; reutilizar componentes; evitar duplicação; tipagem forte; separação de responsabilidades; verificar compatibilidade web/mobile/desktop; validar no monorepo.

Nunca: hardcode secrets; duplicar componentes sem necessidade; ignorar erros TypeScript ou warnings críticos; lógica de negócio no UI; confiar no frontend para segurança; endpoints sem autorização; passwords em texto; expor dados pessoais; funcionalidades incompatíveis com uma plataforma sem justificação; assumir que web funciona automaticamente em mobile/desktop; ignorar estados offline e sync; publicar builds sem validação de segurança.

## 63. Documentação de decisões

ADRs em `docs/architecture-decisions/` (ADR-001, ADR-002, …), cada um com: problema, opções, decisão, consequências, plataformas afetadas, estratégia de migração, impacto na manutenção, segurança e performance.

## 64. Definition of Done

Ver [`contributing.md`](contributing.md#definition-of-done).

## 65. Resultado esperado

DIGITAL REPUBLIC + CIVIC PLATFORM + POLITICAL MOVEMENT + KNOWLEDGE PLATFORM + SOCIAL PARTICIPATION + FUTURE GOVERNANCE + MULTIPLATFORM SUPERAPP.

O utilizador deve sentir: *"Estou a entrar numa infraestrutura digital onde posso compreender, participar e ajudar a construir uma República."*

## 66. Primeira tarefa

Inspecionar ambiente, verificar código, identificar plataformas, relatório de arquitetura, dependências, riscos, arquitetura final, partilha de código, diretórios, modelo de dados, design system, sincronização, offline, distribuição, roadmap — depois iniciar a Fase 1.

Não inventar informações não fornecidas. Em decisões ambíguas, escolher a opção mais segura, escalável, simples de manter, multiplataforma e compatível com o restante sistema. Objetivo: base de produção real, modular, segura, escalável e multiplataforma.

---

**NOME:** REPÚBLICA · **TAGLINE:** LIBERDADE • EVOLUÇÃO • PROSPERIDADE · **VISÃO:** UMA NOVA REPÚBLICA PARA UMA NOVA ERA.
