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

| Origem | Pendente                                                                                                                                                                                                                                                                         | Quando                              |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 1.5    | Login com Google (credenciais Google Cloud) e Apple (conta Apple Developer)                                                                                                                                                                                                      | Quando as contas existirem          |
| 1.6    | LCP em telemóvel (Lighthouse CI, 4G simulada): ~3,6 s vs meta 2,5 s; desempenho 0,89 (TBT já < 100 ms). O título é desenhado cedo; o atraso vem do arranque do React/Next antes do 1.º desenho. Próximo passo: medir com dados reais (Web Vitals) e avaliar menos JS no 1.º ecrã | Antes do lançamento                 |
| 1.6    | Rever a tradução inglesa (rascunho)                                                                                                                                                                                                                                              | Antes do lançamento                 |
| 1.6b   | Chave da Google Cloud Translation API (`GOOGLE_TRANSLATE_API_KEY`), restrita a essa API                                                                                                                                                                                          | Antes do staging (1.12)             |
| 1.7b   | Limite de tentativas de login por IP + email no nosso lado (o Supabase vê o IP do servidor)                                                                                                                                                                                      | Antes do lançamento                 |
| 1.7b   | Códigos de recuperação do MFA e desativar/trocar o fator                                                                                                                                                                                                                         | Antes do lançamento                 |
| 1.6    | Substituir imagens temporárias (`public/images/temp/CREDITS.md`)                                                                                                                                                                                                                 | Antes do lançamento                 |
| 1.12   | Proteção do `main` (merge só com **CI verde**): correr `scripts/github/protect-main.sh`. Exige GitHub Pro em repositório privado                                                                                                                                                 | Quando houver GitHub Pro            |
| 2.1a   | Desligar o registo direto no Supabase (_Allow new users to sign up_); fornecedor de email (SMTP) com SPF, DKIM e DMARC; chaves Turnstile reais; tarefa que apaga contas por confirmar ao fim de 7 dias                                                                           | Antes do staging com registo aberto |
| 2.1b   | Content-Security-Policy na web (autorizar `challenges.cloudflare.com` para o Turnstile)                                                                                                                                                                                          | Antes do lançamento                 |

## Fase 2 — Participação

Ágora (debates, grupos), comentários, consultas, polls, eventos e agenda, voluntariado com matching, fluxo de membros, notificações (email, push, internas), deep links completos, partilha nativa, moderação híbrida, `apps/civic`.

Inclui os níveis 1 a 3 de voto: apoios, sondagens e consultas ([voting.md](voting.md)).

Ordem por dependência: primeiro as contas, depois quem participa e como, por fim os espaços de participação.

| #        | Entrega                                                                                                                                                                                                                                                                                                         | Critério de pronto                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ✅ 2.1a  | Registo pela API: Turnstile, limites por IP e por email, consentimentos, email de confirmação (SMTP) ([ADR-016](architecture-decisions/ADR-016-registo-de-contas.md))                                                                                                                                           | Testes de integração com o Supabase real; resposta igual exista ou não a conta                                     |
| ✅ 2.1b  | Web: criar conta, confirmar o email e escolher a password; termos e privacidade provisórios; mobile e desktop abrem o registo na web                                                                                                                                                                            | E2E de ponta a ponta com axe                                                                                       |
| ✅ 2.2a  | Membros na API: pedido com consentimento (concelho ou diáspora), aprovação por âmbito territorial (papel `MEMBER`), cancelamento, acolhimento guardado no servidor                                                                                                                                              | Integração com a BD real: âmbitos, 404 fora do âmbito, papel dado e retirado                                       |
| ✅ 2.2b  | Membros na web e no painel: `/participar/membro` (explicação, benefícios e princípios provisórios, formulário), estado no perfil, aprovação no painel                                                                                                                                                           | Pedido na web → aprovação no painel → acesso de membro; E2E com axe                                                |
| ✅ 2.2c  | Membros no mobile: estado, pedido e acolhimento retomável noutro dispositivo                                                                                                                                                                                                                                    | Acolhimento começado na web continua no telemóvel                                                                  |
| ✅ 2.3a  | Apoios (nível 1) nas propostas: API, contagem pública nas listas e no detalhe, botão "Apoiar" na web                                                                                                                                                                                                            | Um apoio por pessoa (idempotente); só a contagem é pública; E2E com axe                                            |
| ✅ 2.3b  | Apoios no mobile e no desktop                                                                                                                                                                                                                                                                                   | Apoiar no telemóvel aparece na web                                                                                 |
| ✅ 2.4a  | Comentários e denúncias na API; moderação humana (ocultar com motivo, restaurar, manter) e suspensão de contas, com auditoria; flag `comments`                                                                                                                                                                  | Integração com a BD real: comentar → denunciar → moderar → suspender                                               |
| ✅ 2.4b  | Comentários na web e página de moderação no painel                                                                                                                                                                                                                                                              | Comentar → denunciar → moderar no painel; E2E com axe                                                              |
| ✅ 2.4c  | Comentários no mobile e no desktop                                                                                                                                                                                                                                                                              | Ler, comentar e denunciar nas apps                                                                                 |
| ✅ 2.5a  | Notificações na API: dentro da app e por email, preferências por categoria; eventos de respostas, adesão, moderação e conta                                                                                                                                                                                     | Integração com a BD real; preferências respeitadas; segurança não se desliga                                       |
| ✅ 2.5b  | Centro de notificações e preferências na web (sino com contagem, página, marcar como lidas)                                                                                                                                                                                                                     | Receber → ler → desligar uma categoria; E2E com axe                                                                |
| ✅ 2.5c  | Notificações no mobile (cartão no Perfil) e no desktop (página e contagem na sidebar)                                                                                                                                                                                                                           | Notificação lida na web aparece lida no telemóvel                                                                  |
| ✅ 2.6a  | Sondagens na API (nível 2): participação separada da resposta (hora arredondada, sem ligação), uma resposta por pessoa, fecho automático, resultados depois de fechar, gestão com auditoria; flag `polls`                                                                                                       | Integração com a BD real: unicidade, separação, fecho e recusa de respostas atrasadas                              |
| ✅ 2.6b  | Sondagens na web (`/agora/sondagens`, resposta sem JavaScript, resultados indicativos) e no painel (criar, editar o rascunho, publicar, fechar, apagar)                                                                                                                                                         | Criar no painel → responder na web → resultados depois de fechar; E2E com axe                                      |
| ✅ 2.6c  | Sondagens no mobile (separador Ágora, resposta offline na fila `createPollAnswers`) e no desktop (página `/sondagens`, online)                                                                                                                                                                                  | Resposta offline enviada ao voltar a rede; recusada com aviso se já fechou                                         |
| ✅ 2.7a  | Consultas na API (nível 3): questionário (escolha, escala, comentário), ligação à proposta, âmbito territorial (membros do território), participação separada da resposta, relatório com comentários anónimos; flag `consultations`                                                                             | Integração com a BD real: validação por pergunta, unicidade, separação, âmbito, fecho e relatório                  |
| ✅ 2.7b  | Consultas na web (`/agora/consultas`, questionário sem JavaScript com erros por pergunta, cartão na proposta "Em consulta") e no painel (questionário em blocos, âmbito, publicar, fechar, relatório e CSV)                                                                                                     | Proposta "Em consulta" → responder na web → resultados indicativos; E2E com axe                                    |
| ✅ 2.7c  | Consultas no mobile (Ágora com sondagens e consultas, questionário com resposta offline, cartão na proposta) e no desktop (`/consultas`, online)                                                                                                                                                                | Resposta offline enviada ao voltar a rede                                                                          |
| ✅ 2.8a  | Ágora na API: debates (qualquer conta), grupos (qualquer membro), seguir com aviso dos comentários, apoiar, comentar e denunciar debates, moderação de debates e grupos com auditoria; flag `agora`                                                                                                             | Integração com a BD real: publicar, comentar, apoiar e seguir um debate; grupos; moderação                         |
| ✅ 2.8b  | Ágora na web: entrada `/agora` (debates com atividade e grupos), debates (abrir, apoiar, seguir, comentar, denunciar, apagar), grupos (criar só membros; entrar, sair, abrir debates no grupo) e moderação de debates e grupos no painel                                                                        | Publicar, comentar, apoiar e seguir um debate na web, com aviso a quem segue; E2E com axe                          |
| ✅ 2.8c  | Ágora no telemóvel (separador Debates, debate, abrir debate, grupos, criar grupo) e no computador (Debates e Grupos na barra lateral); seguir, apoiar, comentar e denunciar; as notificações abrem o debate e o grupo na app                                                                                    | Seguir um debate no telemóvel e receber o aviso de um comentário (testes do telemóvel e do computador)             |
| ✅ 2.9a  | Agenda na API: eventos da equipa (`event:manage`), inscrição com capacidade garantida e público por evento, calendário `.ics` com lembretes, avisos de mudança e cancelamento; flag `events`                                                                                                                    | Integração com a BD real: criar, publicar, inscrever (também ao mesmo tempo), mudar a hora, cancelar               |
| ✅ 2.9b  | Agenda na web (`/agenda` com próximos e passados, evento com inscrição sem JavaScript, adicionar ao calendário, próximos eventos na página inicial) e eventos no painel (criar, editar com fuso horário, publicar, cancelar com motivo, inscritos a pedido)                                                     | Inscrever-se num evento na web e adicioná-lo ao calendário; E2E com axe                                            |
| ✅ 2.9c  | Agenda no telemóvel (secção Agenda na Ágora: próximos, os meus, passados; evento com inscrição; os meus eventos guardados no dispositivo para ver sem rede; adicionar ao calendário com lembretes) e no computador (Agenda na barra lateral); as notificações de eventos abrem o evento na app                  | Inscrever → lembrete (calendário) → ver offline (testes do telemóvel e do computador)                              |
| ✅ 2.10a | Voluntariado na API: perfil de qualquer conta, oportunidades da equipa e da coordenação local (no seu território), matching com o porquê, aviso aos compatíveis, candidaturas com consentimento; flag `volunteering`                                                                                            | Integração com a BD real: oportunidade adequada sugerida, sem localização exata; âmbito territorial; consentimento |
| ✅ 2.10b | Voluntariado na web (`/participar/voluntario`: o meu perfil, sugestões com o porquê, oportunidades abertas, as minhas candidaturas; oportunidade com candidatura e consentimento explícito) e no painel (oportunidades do meu território: criar, abrir, fechar, avisar os compatíveis, decidir as candidaturas) | Registar o perfil, ver a sugestão e candidatar-se na web; E2E com axe                                              |
| 2.10c    | Voluntariado no telemóvel e no computador                                                                                                                                                                                                                                                                       | Ver as sugestões e candidatar-se no telemóvel                                                                      |
| 2.11     | Deep links completos e partilha nativa                                                                                                                                                                                                                                                                          | Ligação partilhada abre o mesmo conteúdo em web, mobile e desktop                                                  |
| 2.12     | `apps/civic`: shell de consultas e assembleias                                                                                                                                                                                                                                                                  | Consulta respondida no `apps/civic`                                                                                |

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
