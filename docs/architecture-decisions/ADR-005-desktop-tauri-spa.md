# ADR-005 — Desktop: Tauri 2 com SPA Vite + React

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

A especificação pede Tauri + React para Windows, macOS e Linux, reutilizando o máximo possível. O Tauri não executa um servidor Next.js, por isso a app web não pode ser simplesmente empacotada.

## Opções consideradas

1. **Exportação estática do Next.js dentro do Tauri:** perde rotas dinâmicas e funcionalidades de servidor; frágil.
2. **Tauri a carregar o site remoto:** sem offline real, risco de segurança, não é uma app nativa.
3. **SPA Vite + React própria** que reutiliza `packages/ui`, a lógica e o cliente API.
4. **Electron:** mais pesado em memória; contrário à especificação.

## Decisão

Opção 3: `apps/desktop` = Tauri 2 + Vite + React + TanStack Router, com `packages/desktop-ui` para sidebar, command palette e atalhos.

## Consequências

- Os ecrãs são compostos de novo para desktop (layout multi-coluna), mas reutilizam componentes e hooks.
- Três WebViews diferentes (WebView2, WKWebView, WebKitGTK): obrigam a testar nos três sistemas.
- Instaladores leves (normalmente < 15 MB).

## Plataformas afetadas

Windows, macOS, Linux.

## Estratégia de migração

Se um dia se preferir Electron, a SPA reutiliza-se sem mudanças; só a camada nativa muda.

## Impacto

- **Manutenção:** um terceiro shell de UI, mitigado pela partilha de componentes.
- **Segurança:** allowlist de capabilities, updates assinados, sem lógica de negócio em Rust.
- **Performance:** muito menos memória do que o Electron; arranque rápido.
