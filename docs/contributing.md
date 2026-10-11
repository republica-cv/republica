# Contribuir

## Fluxo

**Nunca se envia código diretamente para o `main`.** O `main` é a versão oficial: só recebe alterações por pull request com o CI verde.

1. Atualizar o `main` local e criar uma branch: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `ci/…`.
2. Commits em **Conventional Commits**, em português: `feat(propostas): filtro por município`.
3. Antes de abrir o PR: `pnpm check` local verde.
4. Abrir um PR (o modelo já traz a checklist da Definition of Done) com descrição e capturas das plataformas afetadas.
5. Esperar pelo CI verde: verificações e testes, deteção de segredos, imagem Docker da API.
6. Merge por **squash** (um commit por PR no `main`); a branch é apagada automaticamente.
7. Mudanças de arquitetura → novo ADR em [architecture-decisions/](architecture-decisions/README.md).

### Proteção do `main`

| Hoje (grátis)                                                                                    | Futuro (GitHub Pro, ~4 USD/mês)                                                                       |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| A regra acima é cumprida **por processo**: o GitHub não a impõe em repositórios privados sem Pro | Ativar a proteção do `main`: merge só por PR, CI obrigatório verde, sem push direto, histórico linear |

Ao ativar o Pro: _Settings → Branches → Add rule_ para `main` (ou pedir ao agente para configurar via `gh api`), com os checks obrigatórios **Formatação, lint, typecheck e testes**, **Deteção de segredos (gitleaks)** e **Imagem Docker da API**.

### Automatismos do repositório

- **CI** em cada push e PR (`.github/workflows/ci.yml`).
- **Deteção de segredos** com gitleaks (`.gitleaks.toml`) sobre todo o histórico. Regras próprias para URLs Postgres com password e chaves do Supabase.
- **Dependabot** (`.github/dependabot.yml`): PRs semanais agrupados (segunda, 06:00 de Cabo Verde) e alertas de segurança. TypeScript e Prisma não sobem de versão major automaticamente (ADR-014).

## Convenções de código

- TypeScript `strict`, sem `any` implícito e sem `@ts-ignore` sem justificação escrita.
- Código e nomes de ficheiros em inglês; textos ao utilizador só por i18n.
- Lógica de negócio fora dos componentes de UI.
- Validação com os schemas Zod de `packages/validation`.
- Pedidos à API só através de `packages/api`.
- Nunca secrets no código. `.env.example` atualizado quando se adiciona uma variável.
- Formatação: Prettier; lint: ESLint (configuração em `packages/config`).

## Definition of Done

Uma funcionalidade só está concluída quando:

- [ ] funciona e está coberta por testes (unitários e, se tocar na API, de integração)
- [ ] tem validação e autorização verificadas no servidor
- [ ] funciona na web e na PWA, quando aplicável
- [ ] funciona no mobile, quando aplicável
- [ ] funciona no desktop, quando aplicável
- [ ] é responsiva: verificada em mobile, tablet, desktop e ultrawide
- [ ] tem estados de loading, erro e vazio
- [ ] tem estados offline e sync, quando aplicável
- [ ] foi verificada em modo offline e com ligação instável, quando aplicável
- [ ] a sincronização entre dispositivos foi verificada, quando aplicável
- [ ] é acessível: verificada com teclado e com leitor de ecrã
- [ ] é localizada: zero strings fixas
- [ ] não tem erros TypeScript nem warnings críticos
- [ ] não contém secrets
- [ ] está documentada (docs/ e, se necessário, ADR)

Quando um item não se aplica, o PR diz porquê. Por exemplo: "admin: só web, por decisão do ADR-00X".

## Conteúdo e ética

- Não inventar posições políticas, números ou citações. Dados de exemplo levam **[DEMO]**.
- Sem dark patterns, urgência artificial, contagens falsas nem notificações excessivas.
- Não recolher dados pessoais além do necessário.
