# Desktop (Windows, macOS, Linux)

Decisão: [ADR-005](architecture-decisions/ADR-005-desktop-tauri-spa.md). App em `apps/desktop`.

## Stack

| Área          | Tecnologia                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base          | **Tauri 2**: backend Rust mínimo + WebView do sistema                                                                                                        |
| Interface     | Vite + React + TypeScript (SPA, sem SSR)                                                                                                                     |
| Routing       | TanStack Router                                                                                                                                              |
| Componentes   | `packages/ui` + componentes da app em `apps/desktop/src/components` (passam para `packages/desktop-ui` quando estabilizarem)                                 |
| Lógica        | os mesmos packages partilhados da web e do mobile                                                                                                            |
| Plugins Tauri | `sql` (SQLite), `notification`, `deep-link`, `updater`, `clipboard-manager`, `dialog`, `fs` (limitado), `global-shortcut`, `window-state`, `single-instance` |

A WebView é diferente em cada sistema: WebView2 no Windows, WKWebView no macOS e WebKitGTK no Linux. Por isso testam-se as três.

## Estado (entregas 1.10a e 1.10b)

- **Janela:** sidebar navy (Início, Propostas), paleta de comandos (`Ctrl+K`: páginas e propostas pelo título), "saltar para o conteúdo" e ligação ao site para as restantes secções.
- **Início:** hero, propostas recentes e números reais da plataforma (sem a secção se a API falhar).
- **Propostas:** lista à esquerda (por páginas) e detalhe à direita (secções, ficha, indicadores, fontes). O endereço é validado antes de qualquer pedido.
- **Estados:** carregamento, erro, vazio e sem ligação ("Tentar novamente"). Aviso DEMO fora de produção.
- **Marca:** tema claro/escuro do sistema, tokens e fontes (`@fontsource`, incluídas na app) iguais aos da web; traduções com `use-intl` (as mesmas mensagens).
- **Rotas por hash** (`#/propostas/…`): a WebView serve só o `index.html`.
- **Camada nativa mínima:** só a janela e o plugin `opener` (ligações `https` no navegador do sistema). CSP com `connect-src` limitado às APIs local, de staging e de produção.
- **Login (1.10b):** o fluxo da web e do mobile (estados partilhados em `@republica/auth/session`): email e password → código TOTP → ativação obrigatória do MFA (código QR, lido com o telemóvel) → Perfil. Sidebar com "Entrar" ou "Perfil".
- **Tokens no cofre do sistema** (Gestor de Credenciais do Windows, Keychain, Secret Service) através de três comandos Rust (`src-tauri/src/secure_store.rs`). Só aceitam chaves da sessão (`sb-…`) e valores pequenos, e só a janela principal os pode usar (permissões declaradas em `build.rs` e concedidas na capability). A sessão vai em partes (`@republica/auth/chunked-storage`). Fora do Tauri (só `vite dev` no navegador), a sessão fica na memória do separador, nunca no `localStorage`.
- **Território e Diáspora (3.3d):** `/territorio` na barra lateral (com a flag `territory`): o mesmo mapa das ilhas do site (`IslandsMap`, Natural Earth), ilha, concelho, núcleo (funções sem nomes, email do núcleo, eventos, propostas e voluntariado do concelho) e `/diaspora` por país, com "Copiar a ligação". Só com rede.
- **Transparência (3.2d):** `/transparencia` na barra lateral (com a flag `transparency`): resumo do ano com as mesmas barras do site (`BarList`), doações por tipo de doador, organizações que mais receberam, entradas recentes e CSV. Só com rede.
- **Observatório (3.1d):** `/dados` na barra lateral (com a flag `observatory`): indicadores por tema e cada indicador com o mesmo gráfico do site (`LineChart`), a tabela de valores, a fonte, a metodologia, o CSV e "Copiar a ligação". Só com rede.
- **Ligações (2.11b):** o esquema `republica://` está registado no sistema (plugin `deep-link`; o instalador regista-o no Windows). A ligação que abre a app e as que chegam com ela já aberta (plugin `single-instance`: uma só janela) abrem a página certa, segundo `packages/deep-links` (ex.: `republica://agenda/<slug>` → Agenda). Uma ligação do site colada na paleta (`Ctrl+K`) também abre na app. Uma ligação nossa sem página na app abre no site; tudo o resto é ignorado. "Copiar a ligação" em propostas, debates, eventos e voluntariado copia a ligação do site (`VITE_WEB_URL`), que abre o mesmo conteúdo na web, no telemóvel e no computador.
- **CSP gerada por build** (`scripts/tauri-config.mjs`): o `connect-src` tem só a API e o Supabase dessa build, a partir das variáveis de ambiente (nenhum domínio escrito no código). Use `pnpm tauri:dev` e `pnpm tauri:build`.

## Correr e compilar

- **Pré-requisitos (uma vez):** Rust (`rustup`), Visual Studio Build Tools com C++ e WebView2 (já incluído no Windows 11).
- **Desenvolvimento:** `pnpm --filter @republica/desktop tauri:dev` (abre a janela; a API local na porta 4000).
- **Instalador:** `pnpm --filter @republica/desktop tauri:build` → `apps/desktop/src-tauri/target/release/bundle/` (`msi/` e `nsis/`). Endereços no build: `VITE_API_URL`, `VITE_WEB_URL`, `VITE_APP_ENV`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (em desenvolvimento, as duas últimas vêm do `.env.local` da raiz). No CI, as do Supabase vêm das variáveis do repositório `STAGING_SUPABASE_URL` e `STAGING_SUPABASE_PUBLISHABLE_KEY`.
- **CI:** o workflow `desktop.yml` gera os instaladores Windows quando a app ou os packages mudam (artefacto `republica-desktop-windows`). Sem assinatura de código por enquanto: o Windows mostra o aviso "editor desconhecido".

## Experiência desktop

- Sidebar persistente com a navegação principal; modo compacto (só ícones).
- **Command palette** com `Ctrl+K` / `Cmd+K`: navegação, pesquisa global, ações.
- Atalhos documentados em ecrã próprio (`?`).
- Múltiplas colunas: lista + detalhe em propostas e documentos.
- Drag and drop para upload de documentos (com permissão).
- Notificações nativas; o estado da janela é lembrado entre sessões.
- Modo apresentação (fullscreen, tipografia maior) para dados e propostas.
- Os links externos abrem no navegador; os links `republica://` (e os `https://republica.cv/…` colados na paleta) abrem dentro da app.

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
