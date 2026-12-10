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

Ativa desde 2026-12-10, quando o repositório passou a público na organização `republica-cv`: o GitHub **impõe** a regra acima, também aos Owners. Só se faz merge por PR, com o check **CI verde** passado e a branch atualizada com o `main`; não há push direto nem force-push, e o histórico é linear (só squash, com a branch apagada depois). Não é preciso aprovação de outra pessoa.

O CI tem um job final, **CI verde**, que só passa se todos os outros passarem (verificações e testes, gitleaks, E2E + Lighthouse, imagem Docker da API). É o único check obrigatório: um job novo entra no `needs` desse job e fica logo coberto.

Num repositório novo (ou se a proteção for desligada), corre-se uma vez, com uma conta Owner:

```bash
scripts/github/protect-main.sh republica-cv/republica
```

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
