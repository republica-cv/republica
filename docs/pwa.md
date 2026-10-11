# PWA

A web (`apps/web`) é instalável como Progressive Web App.

## Componentes

| Peça            | Implementação                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest        | `app/manifest.ts` (Next.js): nome, ícones (maskable incluído), cores dos tokens, `display: standalone`, shortcuts (Propostas, Ágora, Agenda) |
| Service worker  | **Serwist** (sucessor do next-pwa)                                                                                                           |
| Ícones e splash | Gerados a partir de `docs/brand/svg/republica-app-icon.svg` (provisório)                                                                     |
| Push            | Web Push com chaves VAPID; subscrição guardada em `devices`                                                                                  |

## Estratégias de cache

| Recurso                     | Estratégia                                                   |
| --------------------------- | ------------------------------------------------------------ |
| Assets estáticos com hash   | Cache-first, imutáveis                                       |
| Páginas públicas            | Stale-while-revalidate                                       |
| Pedidos à API (GET)         | Network-first com fallback para IndexedDB                    |
| Mutações                    | Nunca em cache; vão para a fila offline (`packages/offline`) |
| Conteúdo "guardado offline" | Pré-carregado explicitamente para IndexedDB e Cache Storage  |
| Sem rede e sem cache        | Página `/offline`                                            |

## Comportamento

- **Indicador online/offline** sempre visível quando offline (componente `OfflineState` / `SyncStatus`).
- **Atualização controlada:** quando há uma versão nova, aparece um toast "Nova versão disponível · Atualizar". Nunca se recarrega sem aviso enquanto o utilizador escreve.
- **Background Sync** quando o navegador suporta (Chromium). Nos outros, a fila envia ao reabrir a app e ao voltar online.
- **iOS:** push web só funciona com a PWA instalada no ecrã principal (iOS 16.4+). A interface explica isto ao utilizador.

## Verificação

Lighthouse (instalabilidade e performance), teste manual de instalação em Android Chrome, iOS Safari e desktop Chrome/Edge, e o cenário E2E 13 ("instalar PWA").
