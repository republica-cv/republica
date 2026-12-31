# API

Servidor: `apps/api` (Fastify + TypeScript). Base: `https://api.republica.cv/api/v1`. Especificação OpenAPI gerada a partir dos schemas Zod e servida em `/api/v1/docs` (fora de produção).

## Estado (entrega 1.4)

| Disponível                                  | Detalhe                                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /health`                               | Processo vivo (não toca na BD). Sem rate limit                                                                                             |
| `GET /ready`                                | BD acessível; 503 `SERVICE_UNAVAILABLE` se não. Sem rate limit                                                                             |
| `GET /api/v1/proposals`                     | Filtros `status` (só estados públicos), `sector`, `municipality` (slug), `priority`, `locale`, `organization` (slug); paginação por cursor |
| `GET /api/v1/proposals/:slug`               | Detalhe; rascunhos e propostas em revisão dão 404                                                                                          |
| `GET /api/v1/posts`, `/posts/:slug`         | Notícias e artigos publicados; filtros `type`, `category`, `organization` (slug)                                                           |
| `GET /api/v1/documents`, `/documents/:slug` | Documentos publicados com versões; filtros `category`, `tag`, `organization` (slug). A chave do ficheiro no Storage nunca sai              |
| `GET /api/v1/territory`                     | Ilhas e concelhos de Cabo Verde, por ordem (filtros de concelho). Cache 1 h                                                                |
| `/api/v1/docs`                              | OpenAPI + Swagger UI, **só fora de produção**                                                                                              |

**Garantias implementadas e testadas:**

- **Política de acesso obrigatória:** cada rota declara `config.access`: `public`, `optional` (pública, mas identifica quem pede se houver token válido; um token inválido conta como anónimo), `authenticated` ou `{ permission }`. Uma rota sem política **impede o arranque**.
- **Formato de erro único** (`VALIDATION_ERROR` com o caminho do campo, `NOT_FOUND`, `RATE_LIMITED`…), mensagem em pt-PT ou en, sem stack traces nem SQL.
- **`x-request-id`** gerado no servidor em todas as respostas (ids enviados pelo cliente são ignorados).
- **Segurança HTTP:** Helmet (HSTS 2 anos, `nosniff`…), CORS só para origens configuradas, rate limit (100 pedidos/min por IP por defeito), logs sem `Authorization` nem cookies.
- **Contratos partilhados:** os schemas Zod de `@republica/validation` validam os pedidos **e** as respostas (um campo a mais ou com tipo errado falha antes de sair).

**Correr localmente:** `pnpm --filter @republica/api dev` (porta 4000, lê o `.env.local` da raiz). Documentação em http://localhost:4000/api/v1/docs.

**Produção:** imagem Docker em `apps/api/Dockerfile` (construída a partir da raiz). Bundle único com os packages `@republica/*`; corre como utilizador `node` (não root), com `HEALTHCHECK`. O CI constrói a imagem e testa `/health` dentro do contentor em cada push.

**Variáveis:** `DATABASE_URL` (obrigatória), `APP_ENV`, `PORT`, `HOST`, `LOG_LEVEL`, `CORS_ORIGINS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, `TRUST_PROXY` (true no Railway). Validadas no arranque, com mensagem clara se faltar algo.

## Tradução automática (entrega 1.6b, ADR-015)

| Rota                                                                          | O que faz                                                                                                                                |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/i18n/:lang/messages`                                             | Textos da interface traduzidos do português (`lang`: fr, es, de, it, nl, ru, ar, zh)                                                     |
| `?translate=<lang>` em `/proposals`, `/posts`, `/documents` (lista e detalhe) | Traduz só os campos de texto; nunca slugs, estados, valores ou ids. A resposta inclui `machineTranslation: { locale, provider, status }` |

`status`: `translated` · `partial` · `unavailable` (sem chave, limite diário ou falha do fornecedor — o texto fica em português). Variáveis: `GOOGLE_TRANSLATE_API_KEY`, `TRANSLATE_DAILY_CHAR_LIMIT` (por defeito 200 000).

## CMS (entrega 1.7c)

Escrita de conteúdo no painel de cada organização, em `/api/v1/console/organizations/:slug/cms` (desde a 3B.8c-3b; antes, `/api/v1/cms`, no painel da plataforma). Na tabela, `/cms/…` é esse caminho. Exige sessão; papéis editoriais exigem MFA (`aal2`), caso contrário a resposta é `403 MFA_REQUIRED`.

| Rota                                                        | Função                                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /cms/proposals`, `/cms/posts`, `/cms/documents`        | Lista por "atualizado em" (desc); filtros `status`, `mine`, `locale`; paginação por cursor                                                                                                                                                           |
| `GET /cms/<tipo>/:id`                                       | Detalhe em qualquer estado                                                                                                                                                                                                                           |
| `POST /cms/<tipo>`                                          | Cria em rascunho; o slug é gerado a partir do título se não for indicado                                                                                                                                                                             |
| `PATCH /cms/<tipo>/:id`                                     | Edita só os campos enviados; exige a `version` lida (`409 CONFLICT` se mudou entretanto)                                                                                                                                                             |
| `POST /cms/<tipo>/:id/transition`                           | Muda o estado (`{ to, version }`)                                                                                                                                                                                                                    |
| `POST /cms/documents/:id/versions`                          | Nova versão do documento                                                                                                                                                                                                                             |
| `POST /cms/documents/:id/versions/:version/file`            | Carregar o PDF da versão (multipart). A API verifica que é mesmo um PDF (pelo conteúdo) e o tamanho, guarda a impressão SHA-256 e audita. Depois de publicado, o ficheiro de uma versão não muda (`409`, `file: locked`)                             |
| `POST /cms/documents/:id/versions/:version/upload`          | **Envio direto, passo 1:** autoriza o envio (permissões, estado, `sizeBytes` até ao limite) e devolve `uploadId` e uma ligação assinada (5 min) para o navegador fazer `PUT` diretamente para o storage, com o tipo e o tamanho assinados            |
| `POST /cms/documents/:id/versions/:version/upload/complete` | **Envio direto, passo 3:** com o `uploadId`, a API lê o ficheiro guardado (tamanho, `%PDF-`, SHA-256), regista-o na versão e audita. Inválido: apagado (`not_pdf`, `too_large`); não enviado: `upload_missing`. Repetir a confirmação não tem efeito |
| `GET /cms/documents/:id/versions/:version/file`             | Ligação temporária (5 min) para o painel, em qualquer estado                                                                                                                                                                                         |
| `GET /documents/:slug/versions/:version/file` (público)     | Só documentos publicados: redireciona (`302`) para uma ligação temporária; nunca em cache. Sem storage configurado: `503`                                                                                                                            |

**Envio direto dos PDFs.** O painel usa o envio direto sempre que há JavaScript: o ficheiro vai do navegador para o storage, sem passar pelo servidor do painel (na Vercel, cada pedido está limitado a 4,5 MB). A chave interna do storage nunca sai da API: o cliente só conhece o `uploadId`, que fica preso ao documento e à versão autorizados. O envio multipart (`…/file`) continua para clientes sem JavaScript.

**Regras editoriais** (`apps/api/src/cms/policy.ts`):

- Quem tem `*:edit` lê e edita tudo, dentro do seu âmbito territorial. O autor (`*:create`) lê os seus conteúdos e edita-os enquanto estão em rascunho.
- Rascunho ↔ revisão: o autor ou um editor. Publicar: `*:publish`. Arquivar ou recuperar: `proposal:archive` / `*:publish`.
- Quem não pode ler um conteúdo recebe `404`, para não se revelar que existe.
- Publicar exige os campos editoriais preenchidos. Propostas com indicadores precisam de pelo menos uma fonte. O erro `VALIDATION_ERROR` lista cada campo em falta (`required_for_publication`).
- Depois da primeira publicação, o slug não muda (`409`, `slug: locked`).
- Papéis com âmbito (ilha/concelho) só criam, veem e editam propostas do seu território.
- Cada edição de proposta guarda uma versão completa em `proposal_versions`. Todas as escritas ficam em `audit_logs`, na mesma transação.
- Fora de produção, o conteúdo criado fica marcado como DEMO.

### Conteúdo por organização (entregas 3B.8c-1 a 3B.8c-3b)

As propostas, as notícias e os documentos são sempre de uma organização. As mesmas rotas estão no painel de cada organização, em `/console/organizations/:slug/cms/proposals`, `…/cms/posts` e `…/cms/documents` (lista, detalhe, criar, editar, mudar de estado, versões e PDFs dos documentos), só com os conteúdos dela:

- **A direção e os editores da organização** (com o segundo fator) escrevem, reveem e publicam. Os papéis da plataforma não contam aqui.
- **Os filiados** escrevem propostas em rascunho e enviam-nas para revisão; não publicam nem escrevem notícias ou documentos (`403`). Cada filiação aprovada numa organização verificada dá, na autenticação, o papel `MEMBER` nessa organização (não fica em `user_roles`; sai quando a filiação acaba ou a organização deixa de estar verificada).
- **Quem não tem papel na organização** recebe `404`; com papel mas sem o segundo fator, `MFA_REQUIRED`. Um conteúdo de outra organização também dá `404`.
- **Organização suspensa ou arquivada:** só leitura (`409`, `organization: <estado>`).
- **Público:** só aparece o conteúdo das organizações verificadas; o filtro `organization` (slug) dá só o de uma. Cada proposta, notícia ou documento traz `organization` (`slug` e `name`), a dona: a página dele na web é na página dela (3B.8c-3a), e as ligações por outra organização levam lá.
- **Secções:** todas as organizações verificadas têm todas as secções em `sections`: o conteúdo (3B.8c-3a) e, desde a 3B.9b, a transparência (sempre pública).
- **Notícias e documentos internos (3B.8d):** no painel, cada notícia ou documento leva `audience`: `everyone` (público), `supporters` (filiados e simpatizantes) ou `members` (só filiados); a `visibility` segue daí (`public` ou `internal`) e as duas vêm nas respostas. As rotas públicas de `/posts` e `/documents` (lista, detalhe e PDF) aceitam sessão: sem ela, só o público (em cache, `public, max-age=60`); com ela, também os internos das organizações de que a conta é filiada ou simpatizante aprovada (`private, no-store`). Quem não os pode ver recebe `404`. Na web, os PDFs internos descarregam-se pela rota do site, que leva a sessão.
- **O painel da plataforma não tem CMS** (3B.8c-3b): a equipa da plataforma não edita o conteúdo de nenhuma organização, e `/cms/...` deixou de existir. O conteúdo do Movimento Libertário gere-se no painel dele.
- **Coordenação territorial (3B.8c-4):** a direção dá a coordenação de uma ilha (`REGIONAL_ADMIN`) ou de um concelho (`LOCAL_COORDINATOR`) na equipa. Numa organização, a coordenação só trata das propostas do seu território (`ORGANIZATION_ROLE_PERMISSIONS`): a de ilha escreve, revê e edita; a de concelho escreve e envia para revisão. Publicar é da direção e dos editores; os filiados continuam com a direção. Todos os papéis da equipa pedem o segundo fator (desde a 3B.8c-4, também `LOCAL_COORDINATOR`, na plataforma e nas organizações). A coordenação que já existia na plataforma ganhou o mesmo papel, no mesmo território, no Movimento Libertário (migração `organization_coordinators`); o papel da plataforma fica para os núcleos e o voluntariado.

## Sincronização (entrega 1.11a, ADR-007)

Só o próprio utilizador vê e altera os seus dados (`self:read` / `self:update`).

| Rota                                     | Função                                                                                                                                                                                    |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /me/preferences`                  | Altera só os campos enviados (`locale`, `theme`, `reducedMotion`, `fontScale` 0,8–2). Guarda a hora do servidor por campo: em conflito entre dispositivos, vence a alteração mais recente |
| `GET /me/saved`                          | Itens guardados que continuam públicos, com título e slug                                                                                                                                 |
| `PUT /me/saved/:targetType/:targetId`    | Guarda uma proposta, notícia/artigo ou documento **público** (idempotente). Rascunhos e conteúdos privados: `404`, sem revelar que existem                                                |
| `DELETE /me/saved/:targetType/:targetId` | Retira (idempotente, `204`). Fica uma marca (`deleted_at`) para os outros dispositivos o retirarem também                                                                                 |
| `GET /sync/changes?since=<cursor>`       | Sem `since`: estado completo. Com `since`: só o que mudou (`preferences` ou `null`; `saved.upserts` e `saved.deletes`, incluindo itens que deixaram de ser públicos) e o novo `cursor`    |

O cursor é a hora do servidor tirada **antes** das leituras: o que mudar durante o pedido chega no seguinte.

## Registo de contas (entrega 2.1a, ADR-016)

| Rota                        | Função                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register`       | Público. `{ email, displayName, locale, acceptTerms: true, captchaToken }` → **sempre** `202 { status: "check_email" }`, exista ou não a conta. CAPTCHA inválido: `400` em `captchaToken`. Sem Turnstile, SMTP ou chave do fornecedor (staging/produção): `503`                                                                                                                                                                                                                        |
| `POST /auth/password-reset` | Público. `{ email, locale }` → **sempre** `202 { status: "check_email" }`. Com conta confirmada, envia pelo nosso SMTP uma ligação de uso único (`/recuperar-password/continuar?token=…`); a web troca-a por uma sessão (só com o botão) e segue para escolher a password. O mesmo limite por endereço do registo (3 por hora) e 5 por hora por IP. Fornecedor ou SMTP em baixo: `503` (a web diz que não foi possível). Substitui o email de recuperação do Supabase, que não chegava |

Limites: 5 pedidos por hora por IP (`429`) e 3 emails por hora por endereço (acima disso, a mesma resposta sem enviar nada). A ligação do email abre `/confirmar-email` na web: a conta só é confirmada quando a pessoa carrega no botão (os antivírus de email que abrem ligações não gastam o token), e a seguir escolhe a password.

## Notificações (entrega 2.5)

Dentro da app e por email, com preferências por categoria (`replies`, `membership`, `moderation`, `security`). A API não guarda texto: cada app traduz pelo `type` (`comment.reply`, `membership.approved`, `membership.rejected`, `comment.hidden`, `comment.restored`, `account.suspended`, `account.reactivated`) com os dados de `data`.

| Rota                                 | Função                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `GET /me/notifications?unread=true`  | As minhas, mais recentes primeiro (paginadas)                             |
| `GET /me/notifications/unread-count` | `{ count }` por ler                                                       |
| `POST /me/notifications/read`        | `{ ids }` (até 100) ou `{ all: true }`; só as minhas                      |
| `GET /me/notification-preferences`   | Todas as categorias com os valores efetivos (`locked` para segurança)     |
| `PUT /me/notification-preferences`   | `{ data: [{ category, inApp?, email? }] }`; `security` fica sempre ligada |

Por defeito: tudo dentro da app; por email, adesão, moderação e segurança (as respostas por email ligam-se no perfil). Os emails só levam texto nosso e dados editoriais (título da proposta, motivo, nota de quem decidiu), nunca o que outra pessoa escreveu. Uma falha no envio fica no log e não desfaz a ação. Sem SMTP (staging/produção), ficam só dentro da app; em desenvolvimento, o email vai para o log.

## Território e Diáspora (entrega 3.3a)

Núcleos locais (por concelho) e comunidades da diáspora (por país). **Sem pessoas:** cada núcleo ou comunidade mostra só funções (ex.: «Coordenação») e um email genérico, nunca nomes, contactos pessoais nem a localização de membros. Gerem-nos a equipa e a coordenação regional (`territory:manage`): cada coordenação só os núcleos das suas ilhas; as comunidades são da equipa nacional.

| Rota                                                                                                             | Função                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /territory/summary`                                                                                         | Ilhas e concelhos com o número de núcleos publicados; diáspora (número de comunidades e países)                     |
| `GET /territory/chapters?region=&municipality=`                                                                  | Núcleos publicados (com ilha e concelho, as duas condições)                                                         |
| `GET /territory/chapters/:slug`                                                                                  | Um núcleo com os eventos que vêm aí, as propostas e as oportunidades de voluntariado do seu concelho                |
| `GET /diaspora/communities?country=`                                                                             | Comunidades publicadas                                                                                              |
| `GET /diaspora/communities/:slug`                                                                                | Uma comunidade                                                                                                      |
| `GET\|POST /admin/territory/chapters`, `GET\|PATCH\|DELETE /admin/territory/chapters/:id`                        | Núcleos do meu território (fora dele: 404; criar fora: `400 out_of_scope`). Só se apaga um rascunho nunca publicado |
| `POST /admin/territory/chapters/:id/publish\|archive`                                                            | Publicar e arquivar                                                                                                 |
| `GET\|POST /admin/diaspora/communities`, `GET\|PATCH /admin/diaspora/communities/:id`, `POST …/publish\|archive` | Comunidades (só a equipa nacional: a coordenação regional recebe 403)                                               |

Auditoria: `chapter.*` e `community.*`.

## Transparência (entregas 3.2a e 3B.9a)

Receitas, despesas, doações e contratos, em CVE (especificação §17). **Quatro olhos:** quem tem `finance:manage` lança; **outra pessoa** com a mesma permissão confirma, e só então a entrada fica pública (a base de dados também recusa quem confirma o que preparou). **Sem nomes de pessoas:** as doações levam só o tipo de doador (particular, empresa ou instituição, ou anónimo) e as pessoas singulares aparecem só como tal; as organizações que recebem aparecem com o nome. Anular deixa a entrada visível, com o motivo.

**Cada dono com as suas contas** (ADR-019, 3B.9a): a plataforma REPÚBLICA gere as dela no painel dela, e cada organização as suas no painel dela, com a tesouraria (`FINANCE`) e a direção (`ORG_ADMIN`). As contas confirmadas são sempre públicas.

| Rota                                                                                   | Função                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /finance/entries?organization=&kind=&year=`                                       | Entradas confirmadas e anuladas (acesso `public`), mais recentes primeiro: data, tipo, categoria, valor, quem (tipo e, se for organização, nome), meio de pagamento, descrição, documento de suporte (se publicado e público) e o motivo da anulação      |
| `GET /finance/summary?organization=&year=`                                             | Resumo de um ano (por defeito, o mais recente): totais por tipo, por mês, por categoria, doações por tipo de doador (particulares, empresas ou instituições e anónimas: contagem e total) e as 10 organizações que mais receberam. As anuladas não contam |
| `GET /finance/entries.csv?organization=&year=`                                         | As entradas do ano em CSV (`transparencia-<organização>-<ano>.csv`)                                                                                                                                                                                       |
| `GET /finance/report.pdf?organization=&year=&locale=`                                  | O relatório do ano em PDF ([ADR-018](architecture-decisions/ADR-018-relatorios-pdf.md)): as secções da página, a entidade, etiquetado, em `pt-PT` ou `en` (outro idioma cai no português). 30 pedidos por minuto por IP                                   |
| `GET\|POST /admin/finance/entries`, `GET\|PATCH\|DELETE /admin/finance/entries/:id`    | As contas da plataforma: lançar, editar e apagar enquanto está por confirmar (`409 locked` depois). Quem edita passa a ser quem preparou. `canConfirm` diz se quem pede pode confirmar                                                                    |
| `POST /admin/finance/entries/:id/confirm`                                              | Confirmar e publicar (quem preparou: `409 same_person`)                                                                                                                                                                                                   |
| `POST /admin/finance/entries/:id/void`                                                 | Anular uma entrada publicada, com o motivo                                                                                                                                                                                                                |
| `/console/organizations/:slug/finance/entries`, `…/:id`, `…/:id/confirm`, `…/:id/void` | As mesmas rotas para as contas de uma organização (`finance:manage` nela: a tesouraria e a direção). Sem papel na organização: `404`; suspensa ou arquivada: só leitura (`409 organization`). Uma entrada de outro dono não existe (`404`)                |

- `organization` é o slug de uma organização verificada (outra: `404`); sem ele, as contas da plataforma.
- Categorias por tipo: receitas (quotas, financiamento público, eventos, vendas, outras); despesas e contratos (eventos, comunicação, deslocações, pessoal, renda, serviços, equipamento, outras); doações sem categoria.
- **Quem:** `organization`, `person` ou, só nas doações, `anonymous`. **Meio de pagamento** (opcional): `bank` (moeda escritural: transferência, depósito, cheque ou cartão), `cash` ou `other`.
- O documento de suporte é opcional: o slug de um documento publicado e público do mesmo dono. A plataforma não tem documentos (3B.8c), por isso as contas dela não levam.
- **Avisos da lei nos partidos** (Lei n.º 102/V/99): ao lançar ou editar, a API responde `409 CONFLICT` com um detalhe `{ path: "law", issue }` por aviso, e só grava com `acknowledgeLaw: true`. Nunca bloqueia. Os avisos aceites ficam na entrada (`lawWarnings`, só no painel, para quem confirma) e na auditoria. As associações e a plataforma não têm estes avisos.

  | `issue`                   | Quando                                                                                  | Lei              |
  | ------------------------- | --------------------------------------------------------------------------------------- | ---------------- |
  | `cash_over_limit`         | Doação acima de 10 000$00 que não entrou pelo banco                                     | art. 24.º, n.º 5 |
  | `person_over_limit`       | Doação de uma pessoa singular acima de 500 000$00                                       | art. 24.º, n.º 3 |
  | `anonymous_over_limit`    | Doação anónima acima de 100 000$00                                                      | art. 24.º, n.º 4 |
  | `anonymous_over_share`    | As doações anónimas do ano passam 2% das receitas do ano até agora (receitas e doações) | art. 24.º, n.º 4 |
  | `organization_over_share` | As doações de pessoas coletivas do ano passam 10% das receitas do ano até agora         | art. 24.º, n.º 2 |
  | `cash_expense`            | Despesa paga em numerário (as despesas fazem-se pela conta bancária do partido)         | art. 32.º, n.º 2 |

  Como as doações não guardam quem doou, os limites «por doador» verificam-se em cada doação. As percentagens contam as entradas do ano por confirmar e confirmadas.

- Auditoria: `finance.create`, `.update`, `.confirm`, `.void`, `.delete` (com o meio de pagamento e os avisos aceites).
- **Nos painéis** (3B.9b): o painel da plataforma (`/financas`) e o de cada organização (`/<slug>/tesouraria`, para a tesouraria e a direção) usam os mesmos ecrãs (`@republica/management`). Num partido, o formulário lembra as regras da lei e, quando a API dá avisos, mostra-os junto ao botão: só grava com a caixa «Li os avisos…» marcada (`acknowledgeLaw`). Quem confirma vê os avisos aceites.

## Observatório (entrega 3.1a)

Indicadores com fonte (especificação §18). **Nunca números sem fonte:** fonte (nome e página `https`) e metodologia são obrigatórias desde o rascunho (também com `CHECK` na base de dados), e só se publica com pelo menos um valor. Gerem-nos **editores e analistas** (`data:manage`, no painel).

| Rota                                                                      | Função                                                                                                                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /indicators?theme=`                                                  | Indicadores publicados (acesso `public`): valor atual e anterior (para a variação), fonte, metodologia, unidade, casas decimais, número de valores e última atualização                 |
| `GET /indicators/:slug`                                                   | Um indicador com o histórico (do mais antigo para o mais recente)                                                                                                                       |
| `GET /indicators/:slug/values.csv`                                        | O histórico em CSV (`indicator,period,value,unit,source,source_url,note`): a fonte vai em cada linha                                                                                    |
| `GET /indicators/:slug/report.pdf?locale=`                                | O relatório do indicador em PDF (ADR-018): valor mais recente e variação, gráfico com texto alternativo, fonte, metodologia e todos os valores. 30 pedidos por minuto por IP            |
| `GET\|POST /admin/indicators`, `GET\|PATCH\|DELETE /admin/indicators/:id` | Gestão: rascunhos, publicados e arquivados. A frequência só muda sem valores (`409 has_values`); só se apaga um rascunho nunca publicado (`409 locked`)                                 |
| `PUT /admin/indicators/:id/values`                                        | Substitui o histórico (até 600 valores, sem períodos repetidos). Período na forma da frequência: `2024` (ano), `2024-T2` (trimestre), `2024-03` (mês); outra forma: `400 period_format` |
| `POST /admin/indicators/:id/publish\|archive`                             | Publicar (sem valores: `400 values`) ou arquivar (sai do Observatório; o histórico fica guardado)                                                                                       |

- Temas (`theme`): os 16 da especificação (população, emprego, desemprego, inflação, dívida, orçamento, educação, saúde, habitação, energia, água, agricultura, pesca, turismo, produtividade, ambiente).
- Cada mudança fica na auditoria (`indicator.create`, `.update`, `.values` com o histórico antes e depois, `.publish`, `.archive`, `.delete`).

## Voluntariado (entrega 2.10a)

Voluntariado com matching. **Qualquer conta se regista como voluntária** (`volunteer:join`); **a equipa e a coordenação local criam oportunidades** (`volunteer:manage`), cada coordenação só no seu território (ilha ou concelho) e as nacionais só a equipa nacional. O perfil nunca é público e a localização fica ao nível do concelho (ou do país da diáspora).

| Rota                                                                                                      | Função                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /volunteering/opportunities?area=&municipality=&remote=`                                             | Oportunidades abertas (acesso `optional`), mais recentes primeiro. Com sessão, `me: { status }` (a minha candidatura)                                                      |
| `GET /volunteering/opportunities/:slug`                                                                   | Uma oportunidade (aberta ou fechada)                                                                                                                                       |
| `GET\|PUT\|DELETE /me/volunteer`                                                                          | O meu perfil: áreas, competências (até 10), disponibilidade, à distância, concelho **ou** país da diáspora, nota e se aceito avisos de oportunidades compatíveis           |
| `GET /me/volunteer/matches`                                                                               | Oportunidades abertas que servem ao meu perfil, as melhores primeiro, com o porquê (`areas`, `skills`, `availability`, `place`: mesmo concelho, mesma ilha ou à distância) |
| `GET\|POST /me/volunteer/applications`, `DELETE /me/volunteer/applications/:opportunityId`                | As minhas candidaturas; candidatar-me exige `consent: true` (partilhar nome, email e concelho com quem gere a oportunidade); `409 closed` ou `already_applied`             |
| `GET\|POST /admin/volunteering/opportunities`, `GET\|PATCH\|DELETE /admin/volunteering/opportunities/:id` | Gestão no meu território (fora dele: 404; criar fora: `400 out_of_scope`); só rascunhos se apagam                                                                          |
| `POST /admin/volunteering/opportunities/:id/open\|close`                                                  | Abrir (publicar ou reabrir) e fechar as candidaturas                                                                                                                       |
| `GET /admin/volunteering/opportunities/:id/applications`                                                  | Candidaturas: nome, email (do fornecedor de autenticação), concelho ou país e a mensagem; ver fica na auditoria                                                            |
| `POST /admin/volunteering/applications/:id/accept\|decline`                                               | Aceitar ou recusar (avisa a pessoa)                                                                                                                                        |
| `POST /admin/volunteering/opportunities/:id/notify-matches`                                               | Avisar os voluntários compatíveis que aceitam avisos, uma vez por oportunidade; devolve quantos, nunca quem                                                                |

- **Matching** (`apps/api/src/lib/matching.ts`): pontos por área, competência (sem acentos nem maiúsculas), disponibilidade e lugar. Uma oportunidade presencial noutra ilha só se sugere se também se fizer à distância e a pessoa aceitar ajudar à distância.
- **Avisos** (categoria `volunteering`, também por email por defeito): `volunteer.match`, `volunteer.applied` (a quem criou a oportunidade), `volunteer.accepted` e `volunteer.declined`.
- **Auditoria:** criar, editar, abrir, fechar, apagar, avisar os compatíveis, ver as candidaturas e decidir.

As apps mostram o voluntariado só com a feature flag `volunteering` (ligada fora de produção).

## Agenda (entrega 2.9a)

Eventos e inscrições. **Quem gere cria os eventos** (`event:manage`, no painel); **qualquer conta se inscreve** (`event:register`), dentro do público de cada evento. O local é o do espaço do evento, nunca a localização de pessoas.

**Dono (3B.8a, como as sondagens e as consultas):**

- **Da plataforma:** sem organização, para qualquer conta e públicos, geridos no painel da plataforma (`/admin/events`; de outro modo, `400` com `issue: platform`). Ficam na agenda da Ágora.
- **De uma organização:** geridos no painel dela, com as mesmas rotas em `/console/organizations/:slug/events`: a direção (`ORG_ADMIN` ganha `event:manage`) e os editores, com o segundo fator. Cada um escolhe quem se inscreve (`audience`: qualquer conta, filiados e simpatizantes, ou só filiados) e quem o vê (`visibility`: público, ou interno, só para quem se pode inscrever: para os outros, a lista não o mostra e a página, a inscrição e o calendário dão `404`).
- **Listas:** sem nada, os da plataforma; com `organization=<slug>`, os dessa organização verificada. Cada evento traz `organization` (`{ slug, name }` ou `null`) e `visibility`. Cada painel só vê os do seu dono.
- **Na web:** a página de cada evento é na Ágora (`/agora/eventos/<slug>`, a ligação que se partilha), seja de quem for; as ligações de antes (`/organizacoes/<org>/agenda/<slug>` e `/agenda/<slug>`) continuam a abrir.

| Rota                                                              | Função                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /events?when=upcoming\|past&municipality=&organization=`     | Agenda (acesso `optional`): os que vêm aí por data de início ou os que passaram (mais recentes primeiro); os da plataforma ou os de uma organização. Publicados e cancelados (com o motivo); nunca rascunhos                                                                                                   |
| `GET /events/:slug`                                               | Um evento: formato (`in_person`, `online`, `hybrid`), início e fim com o fuso do evento, local, concelho, transmissão (https), lugares, inscritos (só a contagem) e `registration` (`open`, `full`, `closed`, `ended`, `cancelled`, pela hora do servidor). Com sessão, `me: { registered, eligible, reason }` |
| `GET /events/:slug/calendar.ics`                                  | O evento em iCalendar (horas em UTC, lembretes na véspera e uma hora antes; cancelado: `STATUS:CANCELLED`)                                                                                                                                                                                                     |
| `GET /me/events?when=`                                            | Os eventos em que me inscrevi (para ter à mão, também offline nas apps)                                                                                                                                                                                                                                        |
| `PUT\|DELETE /me/events/:id/registration`                         | Inscrever-me (idempotente; `409 full`, `closed`, `ended` ou `cancelled`; `403 members_only`) ou cancelar a inscrição (o lugar fica livre)                                                                                                                                                                      |
| `GET\|POST /admin/events`, `GET\|PATCH\|DELETE /admin/events/:id` | Gestão (os da plataforma; os de uma organização, nas mesmas rotas do painel dela): rascunhos, publicados e cancelados. Editar um publicado é possível; apagar só rascunhos (`409 locked`)                                                                                                                      |
| `POST /admin/events/:id/publish`                                  | Publicar (só eventos que ainda não começaram)                                                                                                                                                                                                                                                                  |
| `POST /admin/events/:id/cancel`                                   | `{ reason }`: fica na agenda com o motivo; as inscrições fecham                                                                                                                                                                                                                                                |
| `GET /admin/events/:id/attendees`                                 | Quem se inscreveu: só o nome público e a hora (ver a lista fica na auditoria)                                                                                                                                                                                                                                  |

- **Capacidade:** a inscrição bloqueia a linha do evento (`SELECT … FOR UPDATE`): dois pedidos ao mesmo tempo para o último lugar não passam a capacidade. Não se baixa a capacidade abaixo dos inscritos.
- **Avisos** (categoria `events`, também por email por defeito): mudar a hora ou o local de um evento publicado avisa quem se inscreveu (`event.updated`); cancelar avisa com o motivo (`event.cancelled`).
- **Auditoria:** criar, editar, publicar, cancelar, apagar e ver os inscritos ficam em `audit_logs`.

As apps mostram a agenda só com a feature flag `events` (ligada fora de produção).

## Ágora (entrega 2.8a)

Debates, grupos e seguir. O espaço é **o mais livre e acessível possível** (decisão do fundador): qualquer conta abre debates (`debate:create`, até 5 por dia), qualquer conta cria grupos de qualquer tema (`group:create`, até 5 por dia; até 2026-12-29 eram só os membros do movimento) e qualquer conta entra e sai dos grupos. Texto simples. A moderação é humana e a posteriori (`comment:moderate`), como nos comentários.

| Rota                                                                | Função                                                                                                                                                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /debates?sort=active\|recent&group=`                           | Debates visíveis (acesso `optional`): com atividade mais recente (último comentário) ou os mais novos; filtro pelo slug do grupo. Resumo com `commentCount` e `supportCount` |
| `GET /debates/:slug`                                                | Um debate. Ocultado ou apagado: `body: null` com o estado (e o motivo, se ocultado), para a ligação não se perder. Com sessão, `me: { endorsed, following, mine }`           |
| `GET /debates/:slug/comments`                                       | Comentários do debate (só visível), como nas propostas                                                                                                                       |
| `POST /me/debates`                                                  | `{ title, body, groupId? }`. Num grupo, só quem é membro (`400 not_member`). Quem abre passa a seguir                                                                        |
| `DELETE /me/debates/:id`                                            | Apagar um debate meu (o texto é apagado; sai das listas)                                                                                                                     |
| `PUT\|DELETE /me/endorsements/debates/:id`                          | Apoiar ou retirar (só a contagem é pública)                                                                                                                                  |
| `PUT\|DELETE /me/follows/debates/:id`                               | Seguir ou deixar de seguir (`{ following, followerCount }`)                                                                                                                  |
| `GET /groups`, `GET /groups/:slug`                                  | Grupos visíveis, com `memberCount`, `debateCount` e, com sessão, `me: { member, role }`                                                                                      |
| `POST /me/groups`                                                   | `{ name, description }`; quem cria fica como dono                                                                                                                            |
| `PUT\|DELETE /me/groups/:id/membership`                             | Entrar ou sair (os debates que abri ficam)                                                                                                                                   |
| `POST /me/comments`                                                 | Também `{ debateId, parentId?, body }` (uma proposta **ou** um debate)                                                                                                       |
| `POST /me/reports`                                                  | Também `{ debateId }` ou `{ groupId }`; nunca o próprio (`400 own`)                                                                                                          |
| `GET /admin/moderation/debates\|groups?view=reported\|hidden`       | Denunciados (contagem por categoria e notas, nunca quem denunciou) ou ocultados                                                                                              |
| `POST /admin/moderation/debates\|groups/:id/hide\|restore\|dismiss` | Ocultar com motivo, restaurar ou manter; tudo em `audit_logs`                                                                                                                |

- **Seguir:** um comentário novo num debate avisa quem o segue (categoria `following`, tipo `debate.comment`), exceto quem comentou e quem já recebe o aviso da resposta. Por defeito, só dentro da app.
- **Moderação:** quem escreveu o debate ou criou o grupo é avisado (`debate.hidden`/`restored`, `group.hidden`/`restored`). Um debate ocultado já não recebe comentários.
- **Emails:** os títulos de debates e os nomes de grupos são escritos por pessoas, por isso só entram no email quando são da própria pessoa.

As apps mostram a Ágora só com a feature flag `agora` (ligada fora de produção).

## Consultas (entrega 2.7a)

Nível 3 de voto ([voting.md](voting.md#sondagens-e-consultas)): questionário estruturado, de preferência sobre uma proposta, com **resultado indicativo, não vinculativo**. Os tipos de pergunta são escolha única, escolha múltipla (`maxChoices`), escala de 1 a 5 (com textos opcionais nos extremos) e comentário livre. Cada pergunta pode ser obrigatória ou não.

| Rota                                                              | Função                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /consultations?phase=open\|closed&proposalId=&organization=` | Públicas (acesso `optional`), mais recentes primeiro: as da plataforma, as de uma organização ou as de uma proposta. Trazem `participants` (sempre), `results` (só quando visíveis), `proposal` (só se for pública) e `territory`. Com sessão, `me: { participated, eligible, reason }` |
| `GET /consultations/:id`                                          | Uma publicada; rascunhos e internas fora do público dão `404`                                                                                                                                                                                                                           |
| `POST /me/consultations/:id/answer`                               | `consultation:answer`. `{ answers: [{ questionId, optionIds? \| value? \| text? }] }`. Uma vez por pessoa. Erros por pergunta em `body.answers.<questionId>`: `required`, `invalid`, `too_many`. Recusas: `409` `already_answered` ou `closed`; `403` `members_only` ou `out_of_scope`  |
| `GET /admin/consultations?phase=`                                 | As da plataforma, com `consultation:manage` (administração e editores, com MFA). As de uma organização: as mesmas rotas em `/console/organizations/:slug/consultations`                                                                                                                 |
| `POST /admin/consultations`                                       | Criar em rascunho, com o questionário (1 a 20 perguntas). Âmbito `national`, `island` (`scopeRegion`, slug da ilha), `municipality` (`scopeMunicipality`, slug do concelho) ou `diaspora`; fora do nacional, `audience` tem de ser `members`                                            |
| `PATCH /admin/consultations/:id`                                  | Só rascunhos. `questions` substitui o questionário inteiro                                                                                                                                                                                                                              |
| `POST /admin/consultations/:id/publish` · `/close` · `DELETE`     | Como nas sondagens: prazo entre 1 hora e 1 ano; fechar antes do prazo; apagar só rascunhos                                                                                                                                                                                              |
| `GET /admin/consultations/:id/report`                             | Só depois de fechar (antes: `409` `not_closed`). Resultados e **comentários anónimos**, sem ordem temporal. Fica na auditoria (`consultation.report`)                                                                                                                                   |

- **Separação participação/resposta:** como nas sondagens, e ainda mais forte. Cada resposta a cada pergunta é uma linha solta, sem ligação à pessoa, à participação nem às outras respostas da mesma pessoa. A hora é arredondada à hora.
- **Âmbito territorial:** fora do nacional, só participam **membros com a adesão aprovada** nesse território: o concelho da adesão, a ilha desse concelho ou a diáspora. O território vem da adesão aprovada e não do perfil, que qualquer pessoa pode mudar.
- **Resultados:** contagem por opção, por valor da escala (com a média) e só o número de comentários; os textos ficam no relatório. Na escolha múltipla, as percentagens são sobre quem participou.
- **Fecho automático** pela hora do servidor. Uma resposta que chegue tarde é recusada com `409` `closed`.
- **Auditoria:** criar, editar, publicar, fechar, apagar e ver o relatório ficam em `audit_logs`. Responder não fica.

As consultas aparecem nas apps só com a feature flag `consultations` (ligada fora de produção).

### Dono: a plataforma ou uma organização (entrega 3B.7a)

As sondagens e as consultas são da **plataforma** (sem organização) ou de **uma organização** (ADR-019, decisão do fundador de 2026-12-29).

- **As da plataforma** são para qualquer conta e públicas; as consultas não têm proposta (as propostas são das organizações) nem âmbito territorial. Gerem-se no painel da plataforma (`/admin/polls`, `/admin/consultations`); de outro modo, `400` com `issue: platform`. Aparecem na Ágora global e no espaço cívico.
- **As de uma organização** gerem-se no painel dela, com as mesmas rotas em `/console/organizations/:slug/polls` e `/console/organizations/:slug/consultations`: a direção (`ORG_ADMIN`) e os editores da organização, com o segundo fator. Sem papel na organização: `404`; com papel e sem o segundo fator: `MFA_REQUIRED`. Organização suspensa ou arquivada: o painel só lê (`409` nas mudanças). A proposta de uma consulta tem de ser da mesma organização.
- **Quem responde** (`audience`): qualquer conta (`everyone`), os filiados e simpatizantes aprovados da organização (`supporters`) ou só os filiados (`members`). Fora do âmbito nacional, só filiados, pelo território da filiação.
- **Quem vê** (`visibility`): pública (`public`) ou interna (`internal`), à escolha da organização. Uma interna só existe para quem pode responder: para os outros, a lista não a mostra e a página dá `404`.
- **Listas públicas:** sem nada, as da plataforma; com `organization=<slug>`, as dessa organização verificada (outro slug: `404`); as consultas com `proposalId` são as da organização dona da proposta. Cada sondagem e consulta traz `organization` (`{ slug, name }` ou `null`) e `visibility`.
- **Cada painel só vê as do seu dono:** a equipa da plataforma não vê as das organizações, e uma organização não vê as de outra.

## Sondagens (entrega 2.6a)

Nível 2 de voto ([voting.md](voting.md#sondagens-e-consultas)): pergunta rápida, **resultado indicativo, não vinculativo**. Escolha única ou múltipla (`maxChoices`). Quem responde (`audience`) e quem vê (`visibility`) dependem do dono: ver [Dono: a plataforma ou uma organização](#dono-a-plataforma-ou-uma-organização-entrega-3b7a).

| Rota                                          | Função                                                                                                                                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /polls?phase=open\|closed&organization=` | Públicas (acesso `optional`), mais recentes primeiro, paginadas: as da plataforma ou, com `organization`, as de uma organização. Trazem `participants` (sempre) e `results` (só quando visíveis). Com sessão, `me: { participated, eligible }` |
| `GET /polls/:id`                              | Uma publicada; rascunhos e internas fora do público dão `404`                                                                                                                                                                                  |
| `POST /me/polls/:id/answer`                   | `poll:answer`. `{ optionIds }`. Uma vez por pessoa, sem a mudar. Recusas: `409` `already_answered` ou `closed`; `403` `members_only`; `400` `too_many` ou `invalid`. 30 por minuto                                                             |
| `GET /admin/polls?phase=draft\|open\|closed`  | As da plataforma, com `poll:manage` (administração e editores, com MFA). Mais recentes primeiro. As de uma organização: as mesmas rotas em `/console/organizations/:slug/polls`                                                                |
| `GET /admin/polls/:id`                        | Uma sondagem no painel                                                                                                                                                                                                                         |
| `POST /admin/polls`                           | Criar em rascunho: `{ question, description?, audience, visibility, resultsVisibility, maxChoices, closesAt?, options }` (2 a 10 opções, sem repetidas)                                                                                        |
| `PATCH /admin/polls/:id`                      | Só rascunhos (publicada: `409` `locked`); `options` substitui a lista                                                                                                                                                                          |
| `POST /admin/polls/:id/publish`               | Abre já. Exige `closesAt` entre 1 hora e 1 ano depois (`400` `required`, `too_soon`, `too_far`)                                                                                                                                                |
| `POST /admin/polls/:id/close`                 | Fechar antes do prazo                                                                                                                                                                                                                          |
| `DELETE /admin/polls/:id`                     | Só rascunhos                                                                                                                                                                                                                                   |

- **Separação participação/resposta:** "participou" (`poll_participations`) e "o que respondeu" (`poll_answers`) ficam em tabelas sem ligação entre si, com a hora arredondada à hora (restrição na BD). Nenhuma rota, log ou auditoria junta as duas coisas.
- **Fecho automático:** a sondagem está aberta até `closesAt` e fechada depois, pela hora do servidor, sem tarefas agendadas. Uma resposta que chegue depois (por exemplo, da fila offline) é recusada com `409` `closed`.
- **Resultados:** por defeito (`after_close`) só depois de fechar; com `after_answer`, também para quem já respondeu. No painel, só depois de fechar: ninguém vê resultados parciais por ser administrador.
- **Auditoria:** criar, editar, publicar, fechar e apagar ficam em `audit_logs`. Responder não fica.

As sondagens aparecem nas apps só com a feature flag `polls` (ligada fora de produção até haver regras de participação publicadas).

## Comentários e moderação (entrega 2.4)

Texto simples, público, com o nome de apresentação. Respostas de um só nível. Moderação humana: nenhuma decisão é automática e cada uma fica em `audit_logs`.

| Rota                                                   | Função                                                                                                                                              |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /proposals/:slug/comments`                        | Público (acesso `optional`: com sessão marca `mine`). Mais antigos primeiro, com as respostas. Ocultado ou apagado: `body: null`                    |
| `POST /me/comments`                                    | `comment:create`. `{ proposalId, parentId?, body }`; só em propostas públicas; resposta só a um comentário visível da mesma proposta. 10 por minuto |
| `DELETE /me/comments/:id`                              | Apagar o meu (o texto é apagado; as respostas ficam). Idempotente; de outra pessoa: `404`                                                           |
| `POST /me/reports`                                     | `comment:create`. `{ commentId, category, note? }`; uma denúncia por pessoa e comentário; nunca o próprio. Resposta sempre `202`                    |
| `GET /admin/moderation/comments?view=reported\|hidden` | `comment:moderate`. Contagem por categoria e notas das denúncias abertas, **nunca quem denunciou**                                                  |
| `POST /admin/moderation/comments/:id/hide`             | Ocultar com motivo (`category`); resolve as denúncias abertas                                                                                       |
| `POST /admin/moderation/comments/:id/restore`          | Restaurar um ocultado                                                                                                                               |
| `POST /admin/moderation/comments/:id/dismiss`          | Manter o comentário e arquivar as denúncias                                                                                                         |
| `POST /admin/users/:userId/suspend`                    | `user:manage` (administração). `{ reason }`; bloqueia logo o acesso. Nunca a própria conta nem um `SUPER_ADMIN`                                     |
| `POST /admin/users/:userId/reactivate`                 | `user:manage`. Reativar                                                                                                                             |

Os comentários aparecem nas apps só com a feature flag `comments` (ligada fora de produção até haver regras de participação publicadas).

## Apoios (entrega 2.3)

Nível 1 de voto ([voting.md](voting.md#apoio)). Os resumos e detalhes públicos das propostas trazem `supportCount`; se apoiei ou não, só eu vejo.

| Rota                                    | Função                                       |
| --------------------------------------- | -------------------------------------------- |
| `GET /me/endorsements/proposals/:id`    | `{ endorsed, supportCount }` para quem pede  |
| `PUT /me/endorsements/proposals/:id`    | Apoiar (idempotente), devolve o estado novo  |
| `DELETE /me/endorsements/proposals/:id` | Retirar (idempotente), devolve o estado novo |

Só propostas públicas; as outras dão `404` (não se revela que existem). Não há lista de quem apoiou nem auditoria (o apoio é só da pessoa).

## Organizações (entrega 3B.1, ADR-019)

A plataforma (a REPÚBLICA) é neutra: partidos e associações verificados têm bases, e o Movimento Libertário é uma delas (a organização n.º 1, `FIRST_ORGANIZATION_ID`). O público só vê as organizações verificadas, por ordem alfabética, e nunca as pessoas, o comprovativo do registo ou quem verificou.

| Rota                                 | Função                                                                                                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /organizations?kind=`           | Organizações verificadas (`party`, `association` ou todas), por ordem alfabética (acesso `public`)                                                                                                                                          |
| `GET /organizations/:slug`           | Uma organização verificada, com `sections` (as secções públicas que já tem: todas têm `polls`, `consultations` (3B.7) e `membership` (3B.6); o resto, por agora, só a organização n.º 1). Pedido por verificar, recusado ou suspenso: `404` |
| `GET /organizations/:slug/symbol?v=` | O símbolo de uma organização verificada (PNG, JPEG ou WebP). Com a versão certa (`symbolVersion`), em cache para sempre (`immutable`); sem ela, 5 minutos. Sem símbolo ou organização: `404`. No cliente, `organizationSymbolUrl`           |
| `GET /me/organizations`              | As minhas ligações (filiado ou simpatizante, pendentes e aprovadas). Só a própria pessoa as vê; nenhuma organização sabe de que outras alguém é membro                                                                                      |

**Papéis por organização:** um papel com `scope_organization_id` só autoriza nos recursos dessa organização, e um papel da plataforma só nos da plataforma. Por isso, **a equipa da plataforma não entra nas organizações**. As rotas atuais ainda não indicam a organização e continuam a ser as da REPÚBLICA.

### Painel das organizações (entrega 3B.3a)

Para a equipa de cada organização (`apps/console`, na 3B.3b). Tudo se decide com o papel **na organização**: quem não tem papel nela recebe `404` (não se revela que existe), incluindo a equipa da plataforma. O papel `ORG_ADMIN` (direção) dá `organization:manage` e pede o segundo fator: com sessão `aal1`, a organização responde `MFA_REQUIRED`. Uma organização suspensa ou arquivada fica só de leitura (`409`, `details: [{ path: 'organization', issue: <estado> }]`).

| Rota                                                | Função                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /console/organizations`                        | As organizações onde tenho papel, com o estado, os meus papéis e permissões nelas                                                                                                                                                                                                                                                                  |
| `GET /console/organizations/:slug`                  | Uma delas                                                                                                                                                                                                                                                                                                                                          |
| `PATCH /console/organizations/:slug`                | Mudar sigla, descrição, cor (`#RRGGBB`), email de contacto e site; campo vazio limpa o valor; o nome e o tipo ficam como foram verificados (`organization:manage`, auditado)                                                                                                                                                                       |
| `POST /console/organizations/:slug/symbol`          | `organization:manage` (a direção). Carregar o símbolo em multipart (`file`): PNG, JPEG ou WebP até 512 KB, com o tipo verificado pelo conteúdo (nunca SVG); `400` `not_image` ou `too_large`. Um símbolo novo tem outra versão, e o antigo sai do storage. Auditado (`organization.symbol`)                                                        |
| `DELETE /console/organizations/:slug/symbol`        | Retirar o símbolo (as listas e a página mostram as iniciais)                                                                                                                                                                                                                                                                                       |
| `GET /console/organizations/:slug/symbol`           | O símbolo para a equipa, também antes da verificação (`private`)                                                                                                                                                                                                                                                                                   |
| `GET /console/organizations/:slug/team`             | A equipa: papéis ativos na organização, com o nome de cada pessoa (`organization:manage`)                                                                                                                                                                                                                                                          |
| `POST /console/organizations/:slug/team`            | Dar um papel (`ORG_ADMIN`, `EDITOR`, `FINANCE`, ou a coordenação: `REGIONAL_ADMIN` com `region`, `LOCAL_COORDINATOR` com `municipality`, pelo slug) a quem já tem conta confirmada, pelo email; sem conta: `400` `no_account`; território em falta, a mais ou inexistente: `400`; o mesmo papel no mesmo território: `409` (30 por hora, auditado) |
| `DELETE /console/organizations/:slug/team/:grantId` | Retirar um papel; a última direção nunca sai (`409` `last_admin`) (auditado)                                                                                                                                                                                                                                                                       |

A cor da organização usa-se através de `accentTones` (`@republica/design-system`): tons para texto e faixas que passam WCAG AA nos dois temas, seja qual for a cor escolhida.

### Pedido e verificação (entrega 3B.4a)

Qualquer conta pede o registo de uma organização. Quem pede fica na direção (`ORG_ADMIN`) e acompanha o pedido no painel das organizações, só de leitura até à verificação. A equipa da plataforma (`organization:verify`, só `ADMIN` e `SUPER_ADMIN`, com o segundo fator) revê o pedido: vê os dados públicos, a referência do registo e o comprovativo, **nunca pessoas** (nem quem pediu).

| Rota                                       | Função                                                                                                                                                                                                                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /me/organization-requests/proof`     | Ligação assinada (5 min) para enviar o comprovativo (PDF) diretamente para o armazenamento privado; devolve o `uploadId` (20 por hora, por conta)                                                                                                                                                    |
| `POST /me/organization-requests`           | O pedido: tipo, nome, sigla, descrição, email de contacto genérico, site, referência do registo, `proofUploadId` e `declaration: true`. A API verifica o ficheiro guardado (`upload_missing`, `not_pdf`, `too_large`); no máximo 3 pedidos por verificar por pessoa (`409 too_many_open`); 5 por dia |
| `GET /admin/organizations?status=&kind=`   | Organizações e pedidos, os mais recentes primeiro                                                                                                                                                                                                                                                    |
| `GET /admin/organizations/:slug`           | Uma delas                                                                                                                                                                                                                                                                                            |
| `GET /admin/organizations/:slug/proof`     | Ligação temporária para o comprovativo (fica na auditoria: `organization.proof.view`)                                                                                                                                                                                                                |
| `POST /admin/organizations/:slug/decision` | `verify` e `reject` (pedidos), `suspend` (verificadas), `reactivate` (suspensas), `archive`. Recusar, suspender e arquivar pedem `reason`, que a organização vê. Outra transição: `409 invalid_transition:<estado>`; a organização n.º 1 (`protected: true` na resposta): `409 protected`            |

- O slug vem do nome (sem acentos), nunca é uma página do painel das organizações (`RESERVED_ORGANIZATION_SLUGS`).
- Fora de produção, as organizações pedidas ficam marcadas DEMO.
- **Avisos** (categoria `organizations`, também por email por defeito) à direção: `organization.verified`, `organization.rejected`, `organization.suspended`, `organization.reactivated` e `organization.archived`, com o motivo. A ligação leva ao painel das organizações (`CONSOLE_URL`).
- **Auditoria:** o pedido, cada decisão (com o estado anterior e o motivo) e cada abertura do comprovativo.

## Membros (entrega 2.2a)

As rotas abaixo são as **adesões ao Movimento Libertário** (organização n.º 1), guardadas em `organization_members` desde a 3B.1. A web já usa as rotas de cada organização (3B.6b); o telemóvel e o computador ainda usam estas (até à 3B.10). Só contam as filiações: quem só segue o movimento (simpatizante) tem aqui `null` e pode pedir a adesão, e cancelar a adesão não deixa de seguir.

Ser membro revela uma opinião política (dado sensível): só a própria pessoa e quem aprova veem o pedido, com consentimento explícito (`consents.type = membership`). Tudo fica em `audit_logs`.

| Rota                              | Função                                                                                                                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me/membership`              | O meu pedido e estado (`null` sem pedido)                                                                                                                                                                                                 |
| `POST /me/membership`             | Pedir: `{ municipality }` **ou** `{ diasporaCountry }` (ISO 3166-1, um dos `DIASPORA_COUNTRIES`: todos menos Cabo Verde e territórios desabitados), `acceptPrinciples: true`, `consentData: true`. Com pedido pendente ou aprovado: `409` |
| `DELETE /me/membership`           | Cancelar o pedido ou deixar de ser membro: retira o papel `MEMBER` e o consentimento (idempotente, `204`)                                                                                                                                 |
| `PATCH /me/membership/onboarding` | Marca um passo do acolhimento (`welcome`, `profile`, `principles`, `explore`), guardado no servidor para continuar noutro dispositivo                                                                                                     |

A decisão é da direção do movimento, no painel das organizações (rotas abaixo, 3B.6a). A equipa da plataforma já não vê os pedidos: as rotas `/admin/memberships` saíram (ADR-019).

### Filiados e simpatizantes por organização (entrega 3B.6a)

Cada organização verificada tem filiados (`member`) e simpatizantes (`supporter`). O consentimento é **de cada organização** (`consents.organization_id`): o de uma não autoriza nada noutra. Uma organização nunca sabe de que outras alguém é membro, e a equipa da plataforma não vê membros.

| Rota                                                         | Função                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /me/organizations/:slug/link`                           | A minha ligação (filiado ou simpatizante, com o estado), ou `null`                                                                                                                                                                                                                                                                                                                                                           |
| `PUT /me/organizations/:slug/follow`                         | Seguir (simpatizante): **imediato**, com `{ consentData: true }`; idempotente. Já filiado ou com pedido: `409 already_member`                                                                                                                                                                                                                                                                                                |
| `DELETE /me/organizations/:slug/follow`                      | Deixar de seguir: cancela e retira o consentimento desta organização (idempotente, `204`)                                                                                                                                                                                                                                                                                                                                    |
| `POST /me/organizations/:slug/filiation`                     | Pedir a filiação: `{ municipality }` **ou** `{ diasporaCountry }`, `acceptPrinciples: true`, `consentData: true`. Nos **partidos**, também `partyDeclaration: true` (cidadão cabo-verdiano com 18 anos ou mais, art. 13.º da Lei n.º 102/V/99; sem ela, `400`). **Uma só filiação partidária ativa** (art. 14.º, na BD): noutro partido, `409 party_member_elsewhere`, sem dizer qual. Um simpatizante pode pedir a filiação |
| `DELETE /me/organizations/:slug/filiation`                   | Retirar o pedido ou deixar de ser filiado (idempotente, `204`)                                                                                                                                                                                                                                                                                                                                                               |
| `GET /console/organizations/:slug/members?status=&kind=`     | `member:manage` na organização (a direção, com o segundo fator). Por defeito, os pedidos de filiação pendentes; também os filiados, os simpatizantes e os recusados. Sem papel: `404`; sem o segundo fator: `MFA_REQUIRED`                                                                                                                                                                                                   |
| `POST /console/organizations/:slug/members/:userId/decision` | `{ decision: "approve" \| "reject", note? }` sobre um pedido pendente; nunca o próprio. Avisa a pessoa (`membership.approved` ou `membership.rejected`, com o nome da organização). Organização suspensa ou arquivada: `409`                                                                                                                                                                                                 |

- **O Movimento Libertário** (organização n.º 1) ainda dá o papel `MEMBER` da plataforma a quem aprova, porque as consultas, as sondagens e os eventos só para membros dependem dele até passarem a ser de cada organização (3B.7 e 3B.8).
- **Auditoria:** seguir, deixar de seguir, pedir, retirar e cada decisão (`organization.follow`, `organization.filiation.*`).

## Feature flags (entrega 1.12)

Ver [feature-flags.md](feature-flags.md#api).

## Recursos

```text
/auth           sessão, dispositivos, MFA (proxy para o adapter de auth)
/users          perfil próprio, preferências, exportação e eliminação de dados
/members        adesão e onboarding
/proposals      CRUD, versões, estado, guardar, seguir
/comments       polimórfico
/polls /consultations
/events         + inscrições
/posts          notícias e artigos
/documents      + versões, download
/datasets       + indicadores
/finance        transparência
/volunteers     + oportunidades, matching
/notifications  + preferências
/ai             conversas (fase 4)
/devices        lista e revogação
/sync           push e pull de operações
/admin          operações administrativas
/health /ready  fora de /api/v1
```

## Convenções

**Autenticação.** Header `Authorization: Bearer <JWT>`. O JWT é emitido pelo Supabase Auth e verificado pela API através do JWKS. A web usa cookies `httpOnly` geridos pelo servidor Next.js, que encaminha o token.

**Autorização.** Cada rota declara a permissão necessária, por exemplo `requirePermission('proposal:publish')`. A verificação acontece sempre no servidor, com os papéis lidos da nossa base de dados.

**Validação.** O body, a query e os params são validados com schemas Zod de `packages/validation`, os mesmos que os clientes usam.

**Erros.** Formato único, inspirado no RFC 9457:

```json
{
  "error": {
    "code": "PROPOSAL_NOT_FOUND",
    "message": "Proposta não encontrada.",
    "details": [],
    "requestId": "01J…"
  }
}
```

O `code` é estável e os clientes traduzem-no pela chave i18n. A `message` vem no idioma do header `Accept-Language`.

**Paginação.** Por cursor: `?limit=20&cursor=<opaco>` → `{ data: [], nextCursor }`.

**Filtros e ordenação.** `?status=public&municipality=<id>&sort=-publishedAt`.

**Idempotência.** Todos os `POST`, `PUT`, `PATCH` e `DELETE` aceitam o header `Idempotency-Key`. A fila offline envia-o sempre. As respostas ficam guardadas 24 h por chave.

**Concorrência.** Recursos editáveis devolvem `version`. As atualizações enviam `If-Match: <version>` e, se a versão já mudou, a API responde `409 Conflict` com a versão atual.

**Rate limiting.** Por IP e por utilizador, com limites mais apertados em auth, comentários e IA. Excesso → `429` com `Retry-After`.

**Versionamento.** Uma mudança incompatível dá origem a `/api/v2`. A v1 mantém-se durante um período de transição anunciado, porque há apps instaladas que não atualizam de imediato.

**Observabilidade.** Cada pedido tem `requestId`, logs estruturados (pino) e tracing (OpenTelemetry).

## Cliente

`packages/api` exporta um cliente tipado e hooks TanStack Query usados por todas as apps. Nenhuma app constrói pedidos HTTP à mão.
