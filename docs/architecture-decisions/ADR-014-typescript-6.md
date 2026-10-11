# ADR-014 — Fixar TypeScript 6.0 (não 7)

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

Na criação do monorepo, a versão `latest` do TypeScript era a 7.0 (compilador nativo, reescrito em Go). Várias ferramentas do projeto dependem da API JavaScript do compilador, que o TypeScript 7 não oferece da mesma forma: o `typescript-eslint` 8.71 declara suporte só até `<6.1.0`, e o Next.js e o Expo usam essa API.

## Opções consideradas

1. **TypeScript 7:** builds muito mais rápidos, mas lint com tipos partido e risco no Next e no Expo.
2. **TypeScript 6.0:** última versão sobre a API JavaScript, suportada por todo o ecossistema atual.
3. **Ambos:** TS 7 (`tsgo`) só para typecheck e TS 6 para as ferramentas. Mais complexo; ponderar no futuro.

## Decisão

Fixar `typescript@~6.0` na raiz do monorepo. Reavaliar quando o `typescript-eslint`, o Next.js e o Expo suportarem oficialmente o TypeScript 7.

## Consequências

- Compatibilidade total com as ferramentas escolhidas.
- Typecheck mais lento do que com o TS 7. Aceitável no tamanho atual; a cache do Turborepo compensa.
- A configuração `tsconfig` já evita opções descontinuadas no TS 6 (ex.: `moduleResolution: node`, `baseUrl`), o que facilita a futura migração.

## Plataformas afetadas

Todas (ferramenta de desenvolvimento).

## Estratégia de migração

Quando as dependências suportarem o TS 7: atualizar a versão, correr `pnpm check` e, se tudo passar, atualizar este ADR para "Substituído".

## Impacto

- **Manutenção:** uma só versão de TypeScript em todo o monorepo.
- **Segurança:** nenhum.
- **Performance:** só no tempo de desenvolvimento e CI, não em runtime.
