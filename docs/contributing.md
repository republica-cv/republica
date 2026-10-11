# Contribuir

## Fluxo

1. Criar uma branch a partir de `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
2. Commits em **Conventional Commits**, em português: `feat(propostas): filtro por município`.
3. Abrir um PR com descrição, capturas de ecrã das plataformas afetadas e a checklist da Definition of Done.
4. Todos os checks do CI verdes + 1 revisão aprovada.
5. Mudanças de arquitetura → novo ADR em [architecture-decisions/](architecture-decisions/README.md).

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
