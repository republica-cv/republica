# Base de dados

PostgreSQL gerido pelo Supabase, acedido pelo `apps/api` através do Prisma. O schema vive em `packages/database/prisma/schema.prisma`.

## Como usar (implementado na entrega 1.3)

| Comando (na raiz)  | O que faz                                                                       |
| ------------------ | ------------------------------------------------------------------------------- |
| `pnpm db:migrate`  | Cria e aplica uma nova migração em desenvolvimento a partir de `schema.prisma`  |
| `pnpm db:deploy`   | Aplica as migrações pendentes (CI, staging, produção)                           |
| `pnpm db:seed`     | Dados de referência (papéis, ilhas, concelhos, flags) + dados DEMO. Idempotente |
| `pnpm db:generate` | Gera o cliente Prisma (corre automaticamente no `pnpm install`)                 |
| `pnpm db:studio`   | Explorador visual da base de dados                                              |

- **Versões:** Prisma **7.10** estável (a tag `latest` do CLI apontava para uma 8.0 RC).
- **Ligação:** `createPrismaClient(DATABASE_URL)` de `@republica/database`. Usa o adapter `pg` com **TLS verificado** contra a CA pública do Supabase, embutida em `packages/database/src/supabase-ca.ts` (viaja com o bundle) e com impressão digital fixada num teste. Nunca se desliga a verificação TLS em ambientes remotos.
- **Migrações:** o SQL gerado pelo Prisma pode ser completado à mão (RLS, triggers). A migração `init` ativa o RLS em todas as tabelas, retira acesso a `anon` e `authenticated`, e torna `audit_logs` só de acrescento.
- **Testes de integração** (`src/database.integration.test.ts`) verificam TLS, RLS, privilégios, `audit_logs` e território. Correm dentro de transações anuladas e são ignorados quando não há `DIRECT_URL`.
- **Utilizadores DEMO:** IDs fixos `00000000-0000-4000-8000-00000000000N`. Na entrega 1.5 são criados os utilizadores correspondentes no Supabase Auth, com os mesmos IDs.
- **Território:** as 9 ilhas habitadas e os 22 concelhos são dados reais de referência. As freguesias ficam por carregar a partir de fonte oficial (INE-CV).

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

| Tabela                                                   | Notas                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| `users`                                                  | id = id do Supabase Auth; estado (ativo, suspenso, eliminado) |
| `profiles`                                               | nome público, avatar, bio, município (opcional)               |
| `roles`, `permissions`, `role_permissions`, `user_roles` | RBAC; `user_roles` com âmbito opcional (região ou município)  |
| `sessions`, `devices`                                    | dispositivo, plataforma, último acesso, revogação             |
| `user_preferences`                                       | idioma, tema, acessibilidade, sync                            |
| `consents`                                               | tipo, versão do texto, data, revogação                        |

### Conteúdo (CMS)

| Tabela                           | Notas                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------- |
| `pages`, `posts`                 | slug, status, locale, visibility, version                                    |
| `proposals`, `proposal_versions` | todos os campos da secção 12 da especificação; estado com máquina de estados |
| `documents`, `document_versions` | categoria, ficheiro no Storage, tags                                         |
| `media`                          | tipo, ficheiro, legendas, transcrição                                        |
| `faqs`                           | —                                                                            |
| `content_translations`           | traduções por entidade e locale                                              |

### Participação

| Tabela                                                                                                                   | Notas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `comments`                                                                                                               | texto simples (até 2000), estado `visible`/`hidden`/`deleted`, motivo quando a moderação oculta; alvo por chave estrangeira (hoje `proposal_id`, `CHECK` de um alvo); respostas de um nível por `parent_id`; apagar a conta deixa o fio ("conta eliminada")                                                                                                                                                                                                                                                                                                              |
| `endorsements`                                                                                                           | apoios (nível 1), um por pessoa e por alvo; retirar apaga a linha. Alvo por chave estrangeira com cascata, uma coluna por tipo (hoje `proposal_id`; comentários e debates juntam-se depois), exatamente um por linha (`CHECK`). Só a contagem é pública. Substitui `votes` da especificação, para não confundir com votação ([voting.md](voting.md))                                                                                                                                                                                                                     |
| `polls`, `poll_options`, `poll_participations`, `poll_answers`                                                           | sondagens (2.6): rascunho ou publicada; aberta até `closes_at` (o fecho calcula-se pela hora). `poll_participations` (quem participou, uma por pessoa; apagar a conta deixa a linha sem pessoa) e `poll_answers` (uma linha por opção escolhida) **sem ligação** entre si, com `created_at` arredondado à hora (`CHECK`) e sem `updated_at`. A resposta aponta para `(option_id, poll_id)`: nunca para a opção de outra sondagem                                                                                                                                         |
| `consultations`, `consultation_questions`, `consultation_options`, `consultation_participations`, `consultation_answers` | consultas (2.7): rascunho ou publicada, ligada (ou não) a uma proposta, âmbito `national`/`island`/`municipality`/`diaspora` (`CHECK`: território coerente; fora do nacional, só membros). Perguntas de escolha, escala (1 a 5) ou texto. Participação e respostas **sem ligação** entre si (como nas sondagens), com hora arredondada; cada resposta a cada pergunta é uma linha solta (`CHECK`: exatamente uma opção, um valor ou um texto). Chaves compostas: a resposta nunca aponta para a pergunta de outra consulta nem para a opção de outra pergunta            |
| `events`, `event_registrations`                                                                                          | Agenda (2.9): eventos da equipa (rascunho, publicado ou cancelado com motivo; formato presencial, online ou híbrido; fuso horário do evento; local público e concelho; transmissão só https; capacidade opcional; público `everyone`/`members`) e inscrições (uma por conta; cancelar apaga a linha). `CHECK`: termina depois de começar, lugares positivos, cancelado com motivo                                                                                                                                                                                        |
| `memberships`                                                                                                            | um por pessoa: estado (`pending`, `approved`, `rejected`, `cancelled`), concelho **ou** país da diáspora (restrição na BD), decisão e acolhimento. Dado sensível: só a própria pessoa e quem aprova o veem; histórico em `audit_logs`                                                                                                                                                                                                                                                                                                                                    |
| `volunteers`, `volunteer_opportunities`, `volunteer_applications`                                                        | Voluntariado (2.10): perfil de qualquer conta (áreas e disponibilidade em enums, competências em texto até 10, concelho **ou** país da diáspora — nunca localização exata — e se aceita avisos), oportunidades da equipa ou da coordenação local (rascunho, aberta, fechada; concelho opcional; à distância) e candidaturas com a hora do consentimento de partilha do contacto. `CHECK`: textos não vazios, lugares positivos, datas por ordem, até 10 competências, um só lugar no perfil                                                                              |
| `indicators`, `indicator_values`                                                                                         | Observatório (3.1): indicador com tema, unidade, casas decimais, frequência (ano, trimestre ou mês), fonte (nome e página `https`) e metodologia obrigatórias (`CHECK`); estado `draft`, `published` ou `archived`. Um valor por período (`period_start`, sempre no dia 1), com nota opcional                                                                                                                                                                                                                                                                            |
| `finance_entries`                                                                                                        | Transparência (3.2, 3B.9a): receita, despesa, doação ou contrato em CVE, de um dono (uma organização, ou a plataforma com `organization_id` vazio), com categoria, quem (organização com nome; pessoa singular sem nome; anónimo só nas doações; doações nunca com nome), meio de pagamento (`bank`, `cash`, `other`), documento de suporte opcional, os avisos da lei aceites (`law_warnings`, nos partidos) e estado `pending`, `published` ou `voided` (com o motivo). `CHECK`: quem confirma não é quem preparou (`prepared_by_id`), valor positivo, regras de nomes |
| `local_chapters`, `diaspora_communities`                                                                                 | Território e Diáspora (3.3): núcleo num concelho, comunidade num país (ISO). Funções (até 10, sem nomes) e email genérico; estado `draft`, `published` ou `archived`. `CHECK`: email com forma de email, publicado com data, país em maiúsculas                                                                                                                                                                                                                                                                                                                          |
| `groups`, `group_members`, `debates`, `follows`                                                                          | Ágora (2.8): grupos (qualquer membro cria; papel `owner`/`member`; estado `visible`/`hidden`/`deleted` com motivo da moderação), debates (texto simples, num grupo opcional, `last_activity_at` para ordenar por atividade; apagar a conta mantém o debate) e seguir (alvo por chave estrangeira, hoje só debates, `CHECK` de um alvo). `comments`, `endorsements` e `reports` ganham `debate_id` (e `reports` também `group_id`), sempre com exatamente um alvo (`CHECK`)                                                                                               |
| `reputation_events`                                                                                                      | reputação não financeira, apenas informativa                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### Votação

Níveis e regras em [voting.md](voting.md). Os **boletins vinculativos não existem nesta base de dados**: vivem cifrados no Belenios.

| Tabela                    | Notas                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity_verifications`  | estado, fornecedor, referência, nível, `verified_at`, `expires_at`, `document_hash` (HMAC, para duplicados). **Sem imagens nem dados do documento** |
| `elections`               | título, tipo de boletim, âmbito, regras de elegibilidade, calendário, estado, `belenios_election_id`                                                |
| `election_options`        | candidatos ou opções (cópia para mostrar; a fonte de verdade é o Belenios)                                                                          |
| `election_roles`          | comissão e guardiões por eleição                                                                                                                    |
| `electoral_rolls`         | caderno congelado: eleição, membro, hash de congelamento; imutável depois de "Caderno congelado"                                                    |
| `election_participations` | votou / não votou (se os estatutos o permitirem), sem sentido de voto                                                                               |
| `election_results`        | resultados publicados, número de votantes, link para a prova verificável                                                                            |

Todas as alterações a `elections`, `electoral_rolls` e `election_roles` ficam em `audit_logs`. Um trigger impede alterações ao caderno depois de congelado.

### Território

`regions`, `municipalities`, `parishes`, `local_chapters`, `diaspora_communities`.

### Organizações (ADR-019, entrega 3B.1)

- **`organizations`** guarda partidos e associações com base na plataforma.
  - Tipo `party` ou `association`; o tipo não muda depois de criado (trigger).
  - Estado: `requested` → `verified` ou `rejected`, e depois `suspended` ou `archived`.
  - Cor de destaque (`#RRGGBB`), contactos genéricos e plano (`free`).
  - Comprovativo do registo no armazenamento privado.
  - Quem pediu (`requested_by_id`, fica na direção), o motivo da última decisão (`status_reason`, que a organização vê) e quando foi (`status_changed_at`). A equipa da plataforma não vê quem pediu (3B.4a).
  - O movimento é a organização n.º 1, com o id fixo `00000000-0000-4000-9000-000000000001` (`FIRST_ORGANIZATION_ID`), criada pela migração. Desde a 3B.5a chama-se «Movimento Libertário» (slug `libertario`); a plataforma é a REPÚBLICA.
- **`organization_members`** substitui `memberships`, que fica só para consulta até as apps mudarem.
  - Filiado (`member`) ou simpatizante (`supporter`). O estado é o mesmo das adesões.
  - Território: um concelho ou um país da diáspora (obrigatório nos filiados).
  - `org_kind` é copiado da organização por trigger. Com ele, um índice único parcial garante **uma só filiação partidária ativa por pessoa** (art. 14.º da Lei n.º 102/V/99). Simpatizante de quantas organizações quiser; filiado em quantas associações quiser.
  - Desde a 3B.6a: `party_declaration_at`, quando o filiado de um partido declarou ser cidadão cabo-verdiano com 18 anos ou mais (art. 13.º); uma restrição da BD obriga-o nos filiados dos partidos. O consentimento passou a ser de cada organização (`consents.organization_id`; os de antes da 3B são do movimento).
- **`user_roles.scope_organization_id`:** um papel com organização só conta nos recursos dela, e um sem organização é da plataforma.
- **`organization_id`** nos módulos das organizações: propostas, notícias, documentos, núcleos, comunidades da diáspora, sondagens, consultas, eventos, voluntariado e entradas financeiras.
  - Por omissão é a REPÚBLICA, enquanto as rotas não indicarem a organização. Cada módulo passa a indicá-la na sua entrega (3B.6 a 3B.9).
  - **Eventos (3B.8a):** como as sondagens, `organization_id` pode ficar vazio (os da plataforma, para qualquer conta e públicos, por `CHECK`) e há `visibility`; o público partilha o tipo das sondagens (com `supporters`). Os abertos a todos passaram para a plataforma; os só para membros ficaram do Movimento Libertário.
  - **Notícias e documentos (3B.8d):** `visibility` passou ao tipo das sondagens (`public` ou `internal`) e há `audience`; um `CHECK` obriga a que público seja sempre para todos (`audience = everyone`) e interno só para os filiados (`members`) ou para os filiados e os simpatizantes (`supporters`). As propostas continuam com o tipo antigo (`visibility`), sempre públicas.
  - **Sondagens e consultas (3B.7a):** `organization_id` pode ficar vazio, e então são da plataforma: um `CHECK` obriga-as a ser para qualquer conta (`audience = everyone`), públicas (`visibility = public`) e, nas consultas, sem proposta. O público ganhou `supporters` (filiados e simpatizantes) e há `visibility` (`public` ou `internal`). As abertas a todos e sem proposta passaram para a plataforma; as só para membros e as consultas sobre propostas ficaram do Movimento Libertário.

### Transparência e dados

`donations`, `expenses`, `suppliers`, `contracts`, `financial_reports`, `datasets`, `indicators`, `indicator_values` (cada valor com fonte, data e metodologia obrigatórias).

### Sistema

| Tabela                                                                | Notas                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `saved_items`, `reading_progress`                                     | sincronizados entre dispositivos                                                                                                                                                                                                             |
| `sync_operations`                                                     | registo de operações aplicadas, com chave de idempotência                                                                                                                                                                                    |
| `notifications`, `notification_preferences`                           | notificação dentro da app: categoria, `type` e `data` (o texto traduz-se na app, no idioma de quem lê), `read_at`. Preferência por categoria e canal (`in_app`, `email`); sem linha, valem os valores por defeito; `security` não se desliga |
| `reports`                                                             | denúncias por categoria (spam, assédio, ameaça, ódio, desinformação, ilegal, fora do tema), uma por pessoa e por comentário; estado `open`/`resolved`/`dismissed`. Quem denunciou nunca é mostrado                                           |
| `audit_logs`                                                          | quem, o quê, quando, antes e depois; só acrescenta                                                                                                                                                                                           |
| `feature_flags`                                                       | —                                                                                                                                                                                                                                            |
| `ai_sources`, `ai_chunks` (vector), `ai_conversations`, `ai_messages` | Fase 4                                                                                                                                                                                                                                       |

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
