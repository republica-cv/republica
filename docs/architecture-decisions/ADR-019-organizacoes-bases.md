# ADR-019 — Organizações: bases de partidos e associações numa plataforma neutra

- **Estado:** Aceite (2026-12-28)
- **Data:** 2026-12-28

## Problema

A REPÚBLICA não é um partido. É uma **plataforma** onde os cidadãos, e também os partidos e as associações, podem ter as suas bases. Hoje a plataforma está desenhada para uma só organização: cada pessoa tem uma única adesão (`memberships`), e a tesouraria, os eventos, as sondagens, as consultas e os núcleos são todos da plataforma. O painel (`admin.republica.cv`) gere tudo isso.

Para receber partidos e associações, cada organização precisa do seu espaço:

- os seus membros;
- a sua equipa;
- as suas consultas, eventos e contas.

Os dados de cada uma ficam isolados dos das outras, e a plataforma trata todas por igual.

As regras legais também mudam. A Lei n.º 102/V/99 (partidos políticos) aplica-se a cada partido, não à plataforma:

- só são filiados cidadãos cabo-verdianos maiores de 18 anos (art. 13.º);
- ninguém pode estar filiado em dois partidos (art. 14.º);
- votar não pode depender do pagamento de quotas (art. 17.º);
- há limites aos donativos (art. 24.º e 25.º).

Pela Lei n.º 133/V/2001, a filiação partidária e as convicções políticas são dados sensíveis (art. 8.º). Cada organização é responsável pelos dados dos seus membros, e a plataforma é subcontratante (art. 15.º).

## Decisões do fundador (2026-12-28)

| Tema               | Decisão                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Quem abre uma base | **Partidos e associações**, verificados pela equipa da plataforma antes de ativar                                                     |
| Primeira entrega   | **Filiados e simpatizantes; consultas e sondagens internas; eventos e comunicação; contas da organização**                            |
| Filiação           | **Uma filiação partidária** (art. 14.º); simpatizante de quantas organizações quiser; numa associação, sem limite                     |
| Visibilidade       | **Página pública igual para todas** (lista por ordem alfabética, sem destaques pagos) **mais espaço privado** de membros              |
| A REPÚBLICA        | **Passa a ser uma base igual às outras**, com os membros, a tesouraria, os núcleos e o manifesto que já tem; a plataforma fica neutra |
| Custo              | **Grátis e igual para todas agora**; um plano pago mais tarde                                                                         |
| Aspeto             | O layout da plataforma, com o símbolo, a sigla e **a cor de destaque da organização**, com o contraste validado                       |
| Painéis            | **Dois painéis separados:** o atual só da equipa da plataforma, e um painel novo para as organizações                                 |

### Eventos e conteúdo (decididos em 2026-12-30, para a 3B.8)

- **Eventos como as sondagens:** a direção e os editores criam-nos no painel da organização; em cada evento escolhem quem se inscreve (qualquer conta, filiados e simpatizantes, ou só filiados) e se é público ou interno.
- **A plataforma fica com os seus eventos,** abertos a todos (na agenda da Ágora). Os «só para membros» que já existiam passaram para o Movimento Libertário.
- **Propostas, notícias e documentos passam para o painel de cada organização** (o Movimento Libertário incluído); a equipa da plataforma deixa de editar conteúdo de organizações e fica só com o da plataforma (páginas legais, sobre). Feito na 3B.8c (o painel da plataforma deixou de ter CMS na 3B.8c-3b).
- **Propostas:** os filiados aprovados escrevem-nas em rascunho e enviam-nas para revisão; a direção e os editores reveem e publicam. As notícias e os documentos são só da direção e dos editores.
- **Coordenação territorial por organização:** cada organização pode nomear coordenadores de ilha ou de concelho na sua equipa, que gerem as propostas desse território; os papéis de coordenação da plataforma que já existiam passam para o Movimento Libertário. Decidido a 2026-12-31 (3B.8c-4): a coordenação só trata das propostas (as filiações ficam com a direção), e todos os papéis da equipa pedem o segundo fator, também o de concelho.
- **Notícias e documentos internos:** cada organização escolhe, em cada um, se é público ou interno (só para os filiados, ou para os filiados e simpatizantes).
- **Na web (3B.8a):** a página de cada evento é na Ágora (`/agora/eventos/<slug>`), como as sondagens e as consultas; cada organização tem a sua agenda na página dela.

### Consultas e sondagens (decididas em 2026-12-29, para a 3B.7)

- **Quem cria:** a direção e os editores da organização, no painel dela; publicar pede o segundo fator.
- **Quem responde:** escolhe-se ao abrir cada uma: só os filiados, os filiados e os simpatizantes, ou qualquer conta.
- **Quem vê as perguntas e os resultados:** a organização escolhe, em cada uma, se é pública ou interna (interna: só quem pode responder).
- **As da plataforma ficam da plataforma:** para qualquer conta, públicas e sem ligação a nenhuma organização (Ágora global e espaço cívico). As «só para membros» que já existiam passaram para o Movimento Libertário, no painel dele.
- **Na web (3B.7c),** cada organização tem «Sondagens» e «Consultas» na página dela (`/organizacoes/<slug>/sondagens` e `/consultas`), com as internas só para quem pode responder. A página de cada uma continua na Ágora (`/agora/sondagens/<id>`, a ligação que se partilha), com o caminho a passar pela organização; o espaço cívico só tem as da plataforma.

### Membros (decididos em 2026-12-29, para a 3B.6)

- **A direção de cada organização aprova os filiados**, no painel dela. Coordenadores locais por organização (a aprovar só no seu território) ficam para mais tarde.
- **Seguir (simpatizante) é imediato**, só com o consentimento para essa organização.
- **As adesões ao Movimento Libertário passam para o painel dele.** A secção «Membros» sai do painel da plataforma, porque a equipa da plataforma não vê membros.
- **Na web (3B.6b),** a página de cada organização tem «Participar» (seguir ou pedir a filiação), numa página própria por organização (`/organizacoes/<slug>/membro`), e o perfil mostra «As minhas organizações», que só a própria pessoa vê. Os textos de benefícios e princípios e o acolhimento continuam só no Movimento Libertário (provisórios, DEMO); nas outras organizações aceitam-se «os estatutos e os princípios» delas.

### Nomes (decididos em 2026-12-28, para a 3B.5)

- A **plataforma** fica com o nome **REPÚBLICA** (`republica.cv`); nenhuma organização usa o slug `republica`.
- O **movimento**, a organização n.º 1, passa a chamar-se **«Movimento Libertário»** (`/organizacoes/libertario`). É uma base como as outras.
- As páginas atuais do movimento passam para dentro da página dele: movimento, visão, propostas, notícias, documentos, agenda, transparência e adesão.
- O Movimento Libertário é uma **associação**. Mais tarde pode tornar-se partido. Como o tipo de uma organização não muda depois de criada, essa passagem terá um processo próprio: uma organização nova do tipo `party`, ou uma migração feita pela equipa da plataforma que volte a pedir aos filiados as declarações dos art. 13.º e 14.º.
- A **página inicial** da plataforma diz o que a plataforma é. Mostra as organizações, por ordem alfabética, e o que é de todos: Ágora, Observatório, consultas e território. Nunca o lema nem os princípios de uma organização.

## Decisão

### Modelo de dados

- **`organizations`:**
  - campos: tipo (`party` | `association`), nome, sigla, slug, descrição, símbolo (ficheiro), cor de destaque, contactos genéricos (nunca pessoas), estado (`requested` → `verified` | `rejected`, depois `suspended` | `archived`), comprovativo do registo, quem verificou e quando, plano (`free`) e DEMO;
  - **comprovativo do registo:** para os partidos, a decisão do Tribunal Constitucional publicada no B.O.; para as associações, o documento de constituição. Fica no armazenamento privado e só a equipa da plataforma o vê.
- **`organization_members`** substitui `memberships`:
  - campos: pessoa, organização, tipo (`member`, filiado, ou `supporter`, simpatizante), estado (`pending` | `approved` | `rejected` | `left` | `removed`), concelho ou país da diáspora, consentimento com versão, quem decidiu e motivo;
  - **filiação partidária única** garantida na BD: no máximo uma linha `member` com estado `pending` ou `approved` em organizações do tipo `party`, por pessoa;
  - nos partidos, a filiação pede a declaração de nacionalidade cabo-verdiana e de idade igual ou superior a 18 anos (art. 13.º);
  - um simpatizante recebe as novidades e vê o que a organização publica para simpatizantes, mas não vota.
- **Papéis por organização:**
  - `user_roles` ganha `scope_organization_id`, ao lado do âmbito territorial que já existe;
  - os papéis atuais (`EDITOR`, `FINANCE`, `MODERATOR`, `LOCAL_COORDINATOR`…) passam a valer dentro de uma organização, e junta-se `ORG_ADMIN`, que gere o perfil e a equipa;
  - um papel sem organização é da plataforma.
- **`organization_id`** nas tabelas dos módulos das organizações: eventos, notícias, documentos, sondagens, consultas, entradas financeiras, núcleos, comunidades da diáspora, voluntariado e propostas.
  - Ficam **da plataforma**, sem organização: a Ágora global (debates e grupos), os comentários e a moderação, o Observatório (dados neutros), as flags e as contas de utilizador.
  - **As contas (3B.9, decisão do fundador, 2026-12-31):** a plataforma tem as suas, no painel dela, e cada organização as suas, no painel dela, geridas pela tesouraria e pela direção. As confirmadas são sempre públicas, em todas as organizações. Nos partidos, a API avisa dos limites da Lei n.º 102/V/99 (art. 24.º e 32.º) e só grava com a confirmação de quem lança; nunca bloqueia, e o aviso aceite fica registado.
  - **A Ágora tem dois níveis** (decisão do fundador, 2026-12-29): a **global**, da plataforma, onde qualquer conta participa (abre debates e cria grupos); e a **de cada organização**, onde só os membros dela participam. A segunda chega depois dos membros por organização (3B.6). Fica por decidir se os simpatizantes também participam. A plataforma não verifica a cidadania nem a residência antes da Fase 2B.
- **Migração:** o movimento é a organização n.º 1 (tipo `association`, verificada; «Movimento Libertário» desde a 3B.5a). Todo o conteúdo atual e todas as adesões passam para ela, e as rotas atuais continuam a funcionar (como as da REPÚBLICA) até as apps mudarem.

### Isolamento e neutralidade

- A API filtra sempre pela organização do pedido e só aceita papéis com esse âmbito. Há testes de isolamento entre duas organizações em todas as rotas.
- **A equipa da plataforma não vê os membros nem as contas por confirmar de nenhuma organização.** Só vê o que é público e o comprovativo do registo. O suporte passa pela equipa da própria organização.
- **Uma organização nunca sabe de que outra uma pessoa é membro.** A filiação única verifica-se na BD, e a mensagem é «já tem uma filiação partidária ativa», sem dizer onde.
- Consentimento por organização (art. 8.º, n.º 3, alínea b) da Lei n.º 133/V/2001). Os dados nunca passam para outra organização.
- Neutralidade:
  - lista por ordem alfabética, com as mesmas funcionalidades para todas e sem destaques;
  - a página inicial e o menu passam a ser da plataforma («Sobre a plataforma», «Organizações»);
  - o Movimento Libertário aparece na lista como as outras.
- **Cor de destaque:** a organização escolhe uma cor, e a plataforma calcula tons que passam WCAG AA nos dois temas, com o mesmo validador do design system. Só se usa em cabeçalhos, etiquetas e no PDF, nunca no texto principal nem nos botões de ação.

### Dois painéis

- **Painel da plataforma** (`admin.republica.cv`, só a equipa da plataforma): organizações (pedidos, verificação, suspensão, planos), moderação, Observatório, utilizadores e papéis da plataforma, flags e auditoria.
- **Painel das organizações** (app nova `apps/console`, em `gestao.republica.cv`):
  - entrada com o segundo fator obrigatório para quem gere membros ou contas, e seletor das organizações onde a pessoa tem um papel;
  - perfil (nome, sigla, símbolo, cor), equipa, membros, consultas e sondagens, eventos, notícias e documentos, e tesouraria;
  - para a REPÚBLICA, também os núcleos, o voluntariado e as propostas.
- **Sem duplicar código:** os ecrãs de gestão do painel atual (formulários, listas, estados) passam para um pacote partilhado (`packages/management`), usado pelos dois painéis.

### Planos

O campo `plan` fica preparado, e as funcionalidades são as mesmas para todas. O plano pago, a faturação e os limites têm um ADR próprio, depois do parecer jurídico sobre donativos em espécie.

## Consequências

- **Grande migração:** muitas tabelas ganham `organization_id`, e todas as rotas passam a verificar a organização. Faz-se em entregas pequenas, sempre com a REPÚBLICA a funcionar e com os testes de isolamento.
- **Mais uma app e mais um domínio:** projeto Vercel e DNS para o painel das organizações (`gestao.staging.republica.cv` na staging).
- **Votação vinculativa (Fase 2B):** passa a ser por organização, com o caderno eleitoral de cada uma e as regras dos seus estatutos.
- **A especificação (§1, «plataforma de um movimento») fica atualizada por este ADR:** a plataforma é neutra, e o movimento REPÚBLICA é uma das bases.

**Pendentes jurídicos (antes de abrir a partidos reais, sem bloquear o desenvolvimento):**

- a forma jurídica da plataforma (associação cívica ou política, art. 37.º e 44.º);
- se as bases grátis contam como donativo em espécie (art. 24.º e 25.º);
- o contrato de subcontratação com cada organização;
- a notificação à CNPD de cada organização e da plataforma;
- os documentos aceites como comprovativo.

Os textos para as organizações (termos e contrato) são DEMO até haver jurista.

## Plataformas afetadas

API, web, painel da plataforma, painel das organizações (novo), telemóvel e computador (organizações, aderir e seguir, espaço do membro, consultas, sondagens e eventos), e o espaço cívico (consultas por organização).

## Estratégia de migração

1. Tabelas novas e `organization_id`, com a REPÚBLICA preenchida em todas as linhas existentes.
2. Rotas novas por organização; as rotas atuais passam a apontar para a REPÚBLICA.
3. As apps passam para as rotas novas, módulo a módulo.
4. As rotas antigas saem quando nenhuma app as usar.

`memberships` fica só de leitura até a migração das apps terminar.

## Impacto

- **Manutenção:** um padrão único por módulo (`organization_id` mais um papel com âmbito), e os ecrãs de gestão num só pacote.
- **Segurança:**
  - isolamento testado em todas as rotas;
  - a equipa da plataforma sem acesso aos dados das organizações;
  - o segundo fator obrigatório para quem gere membros e contas;
  - auditoria por organização.
- **Performance:** índices por `organization_id` em todas as tabelas dos módulos. A página pública de cada organização fica em cache (ISR), como as outras.
