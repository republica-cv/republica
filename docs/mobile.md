# Mobile (iOS e Android)

Decisão: [ADR-006](architecture-decisions/ADR-006-mobile-expo.md). App em `apps/mobile`.

## Stack

| Área              | Tecnologia                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Base              | Expo (SDK estável mais recente), Expo Router (rotas por ficheiro, deep links automáticos)                                      |
| Lógica partilhada | `packages/api`, `validation`, `auth`, `offline`, `localization`, `feature-flags`                                               |
| UI                | `packages/mobile-ui` + tokens de `design-system`                                                                               |
| Armazenamento     | `expo-sqlite` (dados), `expo-secure-store` (tokens)                                                                            |
| Notificações      | `expo-notifications` + Expo Push Service                                                                                       |
| Outros            | `expo-local-authentication` (biometria opcional), `expo-calendar`, `expo-sharing`, `expo-document-picker`, `expo-image-picker` |

## Navegação

- **Tabs inferiores:** Início · Propostas · Ágora · Pesquisa · Perfil.
- **"Mais":** Participar, Território, Dados, Media, Transparência, Agenda, Documentos.
- **Stack** por tab; **bottom sheets** para filtros e ações; gestos nativos.

## Deep links

| Tipo                  | Formato                                                   |
| --------------------- | --------------------------------------------------------- |
| Esquema da app        | `republica://`                                            |
| iOS (Universal Links) | `https://republica.cv/…` via `apple-app-site-association` |
| Android (App Links)   | `https://republica.cv/…` via `assetlinks.json`            |

As rotas são as mesmas da web (`/propostas/<slug>`), definidas em `packages/deep-links`. Todos os parâmetros são validados antes de abrir o ecrã.

## Desenvolvimento e builds

- **Dia a dia:** Expo Go ou development build num telemóvel real.
- **Builds:** EAS Build na cloud (não precisa de Mac para iOS).
- **Perfis:** `development`, `preview` (testers internos), `production`.
- **EAS Update** para correções de JavaScript sem passar pelas lojas, com assinatura de código. Mudanças nativas exigem uma build nova.

## Requisitos de loja

- Apple Developer Program (99 USD/ano) e Google Play Console (25 USD, pagamento único).
- Política de privacidade pública e formulários de privacidade (App Privacy e Data Safety) coerentes com o que recolhemos.
- **Eliminação de conta dentro da app**: obrigatória nas duas lojas e já prevista no Perfil.
- Apps de conteúdo político podem passar por revisão adicional. É preciso preparar notas de revisão e uma conta de demonstração.

## Acessibilidade

`accessibilityLabel`, `accessibilityRole` e `accessibilityState` em todos os elementos interativos. Suporte a Dynamic Type e ao tamanho de fonte do Android. Testes manuais com VoiceOver e TalkBack antes de cada release.

## Testes

Unitários (Jest + React Native Testing Library) e E2E com **Maestro** (mais leve que Detox; avaliar na Fase 2).
