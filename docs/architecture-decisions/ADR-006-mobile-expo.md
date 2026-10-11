# ADR-006 — Mobile: Expo com UI própria e lógica partilhada

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

A app mobile tem de parecer nativa (navegação, gestos, acessibilidade) e partilhar o máximo de código com a web, sem comprometer nenhuma das duas.

## Opções consideradas

1. **React Native Web para partilhar componentes com a web:** compromete SEO, performance e o ecossistema shadcn/Tailwind da web.
2. **UI própria em React Native + lógica partilhada:** ecrãs nativos, comportamento idêntico.
3. **Flutter:** sem partilha de código TypeScript.

## Decisão

Opção 2. Expo + Expo Router; `packages/mobile-ui` com componentes RN alimentados pelos tokens de `packages/design-system`. Partilha total de `validation`, `api` (hooks TanStack Query), `auth`, `offline`, `localization` e `feature-flags`.

Builds na cloud com EAS (sem precisar de Mac para iOS); EAS Update para correções OTA.

## Consequências

- Os componentes visuais existem duas vezes (DOM e RN), com a mesma API de props sempre que possível.
- A especificação 51 (variantes por plataforma) é cumprida explicitamente.
- O Metro precisa de configuração para monorepos (ADR-001).

## Plataformas afetadas

iOS, Android.

## Estratégia de migração

Se no futuro se quiser NativeWind ou outra solução de estilo, os tokens já estão em formato neutro.

## Impacto

- **Manutenção:** duas bibliotecas de componentes; lógica única.
- **Segurança:** tokens em armazenamento seguro; nenhum secret no bundle.
- **Performance:** UI nativa; listas virtualizadas (FlashList).
