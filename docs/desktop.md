# Desktop (Windows, macOS, Linux)

Decisão: [ADR-005](architecture-decisions/ADR-005-desktop-tauri-spa.md). App em `apps/desktop`.

## Stack

| Área          | Tecnologia                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base          | **Tauri 2**: backend Rust mínimo + WebView do sistema                                                                                                        |
| Interface     | Vite + React + TypeScript (SPA, sem SSR)                                                                                                                     |
| Routing       | TanStack Router                                                                                                                                              |
| Componentes   | `packages/ui` + `packages/desktop-ui`                                                                                                                        |
| Lógica        | os mesmos packages partilhados da web e do mobile                                                                                                            |
| Plugins Tauri | `sql` (SQLite), `notification`, `deep-link`, `updater`, `clipboard-manager`, `dialog`, `fs` (limitado), `global-shortcut`, `window-state`, `single-instance` |

A WebView é diferente em cada sistema: WebView2 no Windows, WKWebView no macOS e WebKitGTK no Linux. Por isso testam-se as três.

## Experiência desktop

- Sidebar persistente com a navegação principal; modo compacto (só ícones).
- **Command palette** com `Ctrl+K` / `Cmd+K`: navegação, pesquisa global, ações.
- Atalhos documentados em ecrã próprio (`?`).
- Múltiplas colunas: lista + detalhe em propostas e documentos.
- Drag and drop para upload de documentos (com permissão).
- Notificações nativas; o estado da janela é lembrado entre sessões.
- Modo apresentação (fullscreen, tipografia maior) para dados e propostas.
- Os links externos abrem no navegador; os links `https://republica.cv/…` e `republica://` abrem dentro da app.

## Segurança

- `capabilities` do Tauri com allowlist mínima, por janela.
- CSP restritiva; sem carregar conteúdo remoto arbitrário na WebView.
- A WebView fala com a API por HTTPS, como qualquer cliente. Não há lógica de negócio em Rust.
- Tokens guardados no keychain do sistema operativo.

## Distribuição

| Sistema | Formato                                          | Assinatura                                                 |
| ------- | ------------------------------------------------ | ---------------------------------------------------------- |
| Windows | `.msi` / NSIS `.exe`; Microsoft Store (opcional) | Certificado de code signing (OV, ou Azure Trusted Signing) |
| macOS   | `.dmg` (universal: Intel + Apple Silicon)        | Apple Developer ID + notarização                           |
| Linux   | `.AppImage`, `.deb`, `.rpm`                      | Assinatura GPG                                             |

- **Atualizações automáticas:** updater do Tauri com manifesto assinado (Ed25519), canais beta e stable.
- **Builds no GitHub Actions** em runners Windows, macOS e Ubuntu (`tauri-action`).

## Testes

Unitários (Vitest) na UI. E2E com WebdriverIO + `tauri-driver` em Windows e Linux; no macOS o WebDriver não é suportado pelo Tauri, por isso faz-se smoke test manual.
