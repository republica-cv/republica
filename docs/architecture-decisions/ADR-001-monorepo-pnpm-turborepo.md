# ADR-001 — Monorepo com pnpm + Turborepo

- **Estado:** Aceite
- **Data:** 2026-10-11

## Problema

Seis aplicações e cerca de vinte packages têm de partilhar tipos, validação, lógica e tokens sem duplicação, com builds rápidos numa máquina modesta e no CI.

## Opções consideradas

1. **pnpm workspaces + Turborepo:** simples, cache de tarefas, bom suporte para Expo e Next.
2. **Nx:** mais poderoso, mas com mais configuração e conceitos próprios.
3. **Repositórios separados:** obriga a publicar packages e a sincronizar versões; contraria a regra da fonte única.

## Decisão

pnpm workspaces + Turborepo. Packages internos com o prefixo `@republica/*`, consumidos a partir do código-fonte TypeScript, sem build intermédio quando possível.

## Consequências

- Um único `pnpm install`; mudanças em vários packages num só PR.
- O Expo (Metro) exige configuração para monorepos (`node-linker` e `metro.config.js`); vem documentado no setup.
- O CI usa `turbo --filter` para correr só o que mudou.

## Plataformas afetadas

Todas.

## Estratégia de migração

Turborepo e Nx usam workspaces pnpm standard. Trocar de ferramenta não mexe no código.

## Impacto

- **Manutenção:** positivo; uma só configuração de lint, TS e testes.
- **Segurança:** um só lockfile para auditar.
- **Performance:** a cache do Turbo reduz o tempo de CI e dos builds locais.
