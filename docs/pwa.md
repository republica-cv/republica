# PWA

A web (`apps/web`) é instalável como Progressive Web App (entrega 1.8).

## Componentes

| Peça           | Implementação                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest       | `src/app/manifest.ts`: nome e descrição (via `@republica/localization`), ícones (incluindo maskable), cores da marca, `display: standalone`, atalhos (Propostas, Media, Documentos) |
| Service worker | **Serwist** (`@serwist/turbopack`): fonte em `src/sw/sw.ts`, servido em `/serwist/sw.js` pela rota `src/app/serwist/[path]/route.ts`; só ativo no build de produção                 |
| Ícones         | `public/icons/*`, gerados a partir de `docs/brand/svg` por `node scripts/brand/pwa-icons.mjs` (maskable com o símbolo a 60%, dentro da zona segura)                                 |
| Registo        | `PwaProvider` (`src/components/pwa/pwa.tsx`), no layout                                                                                                                             |
| Push           | Fase 2: Web Push com chaves VAPID; subscrição guardada em `devices`                                                                                                                 |

## Estratégias de cache

| Recurso                                                                      | Estratégia                                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Páginas pessoais (`entrar`, `perfil`, `conta`, `recuperar-password`, `auth`) | **Sempre da rede, nunca guardadas** (ver Privacidade)                    |
| Ficheiros do build (`/_next/static`, com hash)                               | Cache-first, 1 ano                                                       |
| Imagens do site                                                              | Stale-while-revalidate, 30 dias, até 60                                  |
| Páginas públicas visitadas (HTML e dados RSC)                                | Network-first (4 s); sem rede, a última cópia guardada (14 dias, até 50) |
| Sem rede e página nunca visitada                                             | Página `/offline` (ou `/en/offline`), pré-guardada na instalação         |
| Mutações                                                                     | Nunca em cache (a fila offline chega com a sincronização, 1.11)          |

## Privacidade

Dados pessoais nunca ficam no dispositivo, mesmo num telemóvel partilhado. São duas barreiras:

1. **Caminho:** as páginas pessoais (com ou sem prefixo de idioma) vão sempre à rede (`NetworkOnly`).
2. **Cabeçalho:** o servidor junta `X-Republica-Personal: 1` a essas páginas (`next.config.ts`). O worker nunca guarda uma resposta com essa marca.

O `Cache-Control: private, no-store` não serve para esta distinção: o Next marca assim todas as páginas dinâmicas, incluindo as públicas.

## Comportamento

- **Indicador online/offline** (`ConnectionStatus`): sem rede, aparece sempre "Está offline. A mostrar o que foi guardado." (nunca se esconde). Quando a rede volta, aparece um aviso breve. É anunciado aos leitores de ecrã.
- **Atualização controlada:** uma versão nova fica à espera até a pessoa carregar em "Atualizar" (`skipWaiting: false`). Nunca se recarrega sem aviso, nem quando o worker é instalado pela primeira vez.
- **O worker nunca fica em cache:** `/serwist/*` tem `Cache-Control: no-cache`, para as versões novas chegarem logo.
- **iOS:** ícone `apple-touch-icon` e `appleWebApp`. O push web só funciona com a PWA instalada no ecrã principal (iOS 16.4+).

## Verificação

- **E2E** `e2e/pwa.spec.ts` (só no build de produção):
  - manifest e ícones;
  - o worker passa a controlar a página;
  - a página visitada abre sem rede, com o aviso de offline;
  - a página nunca visitada mostra "sem ligação", em PT e EN;
  - o aviso de ligação restabelecida;
  - o login nunca fica guardado.
- **Lighthouse** no CI.
- **Manual:** instalar em Android Chrome, iOS Safari e desktop Chrome/Edge.
