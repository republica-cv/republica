# @republica/management

Ecrãs de gestão partilhados pelos dois painéis ([ADR-019](../../docs/architecture-decisions/ADR-019-organizacoes-bases.md)):

- painel da plataforma: `apps/admin`, em `admin.republica.cv`;
- painel das organizações: `apps/console`, em `gestao.republica.cv`.

| Caminho                               | Conteúdo                                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `@republica/management/form`          | Estado dos formulários (`EditorState`, `EditorAction`), leitura dos campos e erros por campo              |
| `@republica/management/auth`          | Estado dos formulários de entrada e do segundo fator                                                      |
| `@republica/management/events`        | Eventos: campos ↔ API, fusos                                                                              |
| `@republica/management/polls`         | Sondagens: campos ↔ API, opções, fecho                                                                    |
| `@republica/management/consultations` | Consultas: perguntas ↔ API                                                                                |
| `@republica/management/components/*`  | Formulários, listas e estados (eventos, sondagens, consultas, tesouraria, voluntariado, núcleos, entrada) |

**Regra:** os componentes não sabem que painel os usa. Cada formulário recebe a sua Server Action (`action`). O painel da plataforma passa as ações das rotas da plataforma (hoje, as da REPÚBLICA), e o das organizações passa as da organização. As peças que só existem na plataforma (Observatório, flags, menu, moderação) ficam no `apps/admin`.

Para o Tailwind ver as classes, cada painel declara `@source '…/packages/management/src'` no seu CSS e junta `@republica/management` a `transpilePackages`.
