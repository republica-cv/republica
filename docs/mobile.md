# Mobile (iOS e Android)

Decisão: [ADR-006](architecture-decisions/ADR-006-mobile-expo.md). App em `apps/mobile`.

## Stack

| Área              | Tecnologia                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base              | Expo SDK 58 (React Native 0.88, React 19.3), Expo Router (rotas por ficheiro em `src/app`, deep links automáticos)                                             |
| Lógica partilhada | `api-client` (com TanStack Query), `validation`, `localization` (mensagens e formatação), `design-system` (tokens); depois `auth`, `offline`, `feature-flags`  |
| UI                | Tokens de `design-system`; componentes em `apps/mobile/src/components` (passam para `packages/mobile-ui` quando estabilizarem ou houver um segundo consumidor) |
| Armazenamento     | `expo-sqlite` (dados), `expo-secure-store` (tokens)                                                                                                            |
| Notificações      | `expo-notifications` + Expo Push Service                                                                                                                       |
| Outros            | `expo-local-authentication` (biometria opcional), `expo-calendar`, `expo-sharing`, `expo-document-picker`, `expo-image-picker`                                 |

## Estado (entrega 1.9a)

- **Tabs:** Início (hero, propostas recentes, números reais da plataforma) · Propostas (lista paginada e detalhe) · Ágora, Pesquisa e Perfil ("disponível em breve").
- **Estados:** a carregar, erro, vazio e **sem ligação** (com "Tentar novamente"); puxar para atualizar; os dados voltam a ser pedidos quando a rede regressa.
- **Tema:** claro e escuro conforme o sistema, com as cores, fontes (Sora, Inter, Cormorant, incluídas na app) e espaçamentos da marca. O texto acompanha o tamanho de letra do sistema.
- **Idioma:** como na web, um telemóvel em inglês abre em inglês; qualquer outra língua abre em português.
- **Aviso DEMO** fora de produção (`EXPO_PUBLIC_APP_ENV` ≠ `production`).
- **Fontes das propostas:** só ligações `http(s)` abrem no navegador (nunca outros esquemas).

## Sessão (entrega 1.9b)

- **Fluxo igual ao da web:** email e password → código da aplicação autenticadora (se a conta tiver MFA) → ativação obrigatória do MFA (se o papel o exigir) → Perfil. Validação local com os mesmos esquemas da API; erros com as mensagens `auth.errors.*`.
- **Fornecedor atrás do adaptador** (ADR-004): `@republica/auth/native` cria a `AuthGateway`; a app nunca chama o Supabase diretamente e só usa a chave publicável.
- **Tokens no Keychain/Keystore** (`expo-secure-store`), só neste dispositivo e com o telemóvel desbloqueado (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); a sessão é guardada em partes, por causa do limite de tamanho por valor.
- **Renovação do token só com a app em primeiro plano.** Se a sessão terminar noutro lado (revogada no site), a app volta ao ecrã de entrada e apaga da memória os dados da conta.
- **Ativação do MFA no telemóvel:** o botão abre a aplicação autenticadora (`otpauth://`), e a chave também pode ser introduzida à mão.
- **Perfil:** nome, concelho, papéis, estado do MFA e "Terminar sessão". A gestão de sessões e a recuperação de password fazem-se no site.
- **Configuração:** `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` vêm do `.env.local` da raiz em desenvolvimento (`app.config.ts` lê só estas duas) ou de `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` nas builds.

## Correr no telemóvel (Expo Go)

1. Instalar a app **Expo Go** (App Store ou Play Store). O telemóvel e o computador têm de estar na mesma rede Wi-Fi.
2. Arrancar a API: `pnpm --filter @republica/api dev` (porta 4000, aceita ligações da rede local).
3. Arrancar a app: `pnpm --filter @republica/mobile start` e ler o código QR com a câmara (iOS) ou com o Expo Go (Android).

Por defeito, a app procura a API no mesmo computador que a serve, na porta 4000. Para outra API (outra porta, ou a staging), definir `EXPO_PUBLIC_API_URL` em `apps/mobile/.env.local`. Na primeira vez, o Windows pode pedir para permitir o Node.js na rede privada.

## Navegação

- **Tabs inferiores:** Início · Propostas · Ágora · Pesquisa · Perfil.
- **"Mais":** Participar, Território, Dados, Media, Transparência, Agenda, Documentos.
- **Observatório (3.1d):** `/dados`, fora da barra de separadores. Abre-se no Início (com a flag `observatory`) e pelas ligações. A lista por tema e cada indicador aberto ficam no dispositivo (SQLite) e veem-se sem rede, com a data da cópia. Cada indicador mostra:
  - o valor em destaque e a variação neutra;
  - uma linha de tendência decorativa (`react-native-svg`, cor `chart-series`), porque os valores estão na lista que o leitor de ecrã lê;
  - a fonte, a metodologia, o CSV e o botão para partilhar.
- **Stack** por tab; **bottom sheets** para filtros e ações; gestos nativos.
- **Transparência (3.2d):** `/transparencia`, fora da barra, aberta do Início (com a flag `transparency`). Mostra o resumo do ano: totais, despesas por categoria em barras (decorativas; rótulo e valor em texto), doações por tipo de doador e as entradas mais recentes, com as anuladas e o motivo. Nunca há nomes de doadores nem de pessoas singulares. O resumo fica no dispositivo e vê-se sem rede.
- **Território e Diáspora (3.3d):** `/territorio` e `/diaspora`, fora da barra, abertos do Início (com a flag `territory`). O mapa das ilhas é desenhado na app a partir do Natural Earth (`@republica/geo` com `react-native-svg`, sem serviços de terceiros): os concelhos com núcleo ficam na cor da série, com legenda, e tocar numa ilha abre-a. A lista das ilhas é a navegação dos leitores de ecrã. Cada núcleo mostra as funções da equipa (nunca nomes), o email do núcleo e o que acontece no concelho. O resumo, os núcleos e as comunidades ficam no dispositivo e veem-se sem rede; um núcleo aberto sem rede mostra a cópia, sem os eventos nem as propostas.

## Deep links

| Tipo                  | Formato                                                   |
| --------------------- | --------------------------------------------------------- |
| Esquema da app        | `republica://`                                            |
| iOS (Universal Links) | `https://republica.cv/…` via `apple-app-site-association` |
| Android (App Links)   | `https://republica.cv/…` via `assetlinks.json`            |

As ligações partilhadas são sempre as do site (`https://republica.cv/organizacoes/libertario/agenda/<slug>`); `packages/deep-links` diz, para cada conteúdo, o caminho na web, no telemóvel e no computador, e lê qualquer ligação (com ou sem idioma, pesquisa ou âncora). Tudo o que vem de fora é validado (domínio, `https`, slug ou id) antes de abrir um ecrã.

| Conteúdo     | Web                                         | Telemóvel                    | Computador                   |
| ------------ | ------------------------------------------- | ---------------------------- | ---------------------------- |
| Proposta     | `/organizacoes/libertario/propostas/<slug>` | `/propostas/<slug>`          | `/propostas/<slug>`          |
| Debate       | `/agora/debates/<slug>`                     | `/agora/debates/<slug>`      | `/debates/<slug>`            |
| Grupo        | `/agora/grupos/<slug>`                      | `/agora/grupos/<slug>`       | `/grupos/<slug>`             |
| Evento       | `/organizacoes/libertario/agenda/<slug>`    | `/agora/eventos/<slug>`      | `/agenda/<slug>`             |
| Voluntariado | `/participar/voluntario/<slug>`             | `/agora/voluntariado/<slug>` | `/voluntariado/<slug>`       |
| Consulta     | `/agora/consultas/<id>`                     | `/agora/consultas/<id>`      | `/consultas/<id>`            |
| Indicador    | `/dados/<slug>`                             | `/dados/<slug>`              | `/dados/<slug>`              |
| Núcleo       | `/territorio/nucleos/<slug>`                | `/territorio/nucleos/<slug>` | `/territorio/nucleos/<slug>` |
| Comunidade   | `/diaspora/<slug>`                          | `/diaspora/<slug>`           | `/diaspora/<slug>`           |

- **Abrir:** `src/app/+native-intent.tsx` traduz a ligação do site para o ecrã da app; uma ligação nossa sem ecrã na app (notícias, documentos) abre o início.
- **Só estes caminhos abrem na app** (`app-links.json`, igual a `APP_LINK_PREFIXES`; um teste confirma). O resto continua no navegador.
- **Endereços antigos (3B.5c):** as propostas, notícias, documentos, agenda, transparência e adesão passaram para dentro de `/organizacoes/libertario`. A web redireciona os endereços antigos (308, no mesmo idioma), `parseLink` lê-os (as ligações já partilhadas continuam a abrir) e `APP_LINK_PREFIXES` inclui-os. Os caminhos das secções vêm de `sectionPath` (`@republica/deep-links`).
- **Verificação do domínio:** a web serve `/.well-known/apple-app-site-association` (com `APPLE_TEAM_ID`) e `/.well-known/assetlinks.json` (com `ANDROID_CERT_SHA256`, as impressões SHA-256 dos certificados de assinatura, separadas por vírgulas). Sem eles, respondem 404 e as ligações abrem no site.
- **Domínios:** por defeito, `republica.cv` e `www.republica.cv`; na staging, `EXPO_PUBLIC_LINK_HOSTS=staging.republica.cv` no build. Mudar os domínios ou os caminhos exige uma build nova.
- **Partilhar:** o botão "Partilhar" (propostas, debates, eventos, voluntariado, núcleos e comunidades) abre a folha de partilha do sistema com a ligação do site (`EXPO_PUBLIC_WEB_URL`); na web, usa a partilha do navegador ou copia a ligação.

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

Unitários com Jest (`jest-expo`) + React Native Testing Library, com as traduções reais (`pnpm --filter @republica/mobile test`). O CI também confirma que o Metro empacota a app. E2E com **Maestro** (mais leve que Detox; avaliar na Fase 2).

Nota: o `jest-expo` localiza os mocks nativos pelo caminho na pilha de chamadas, o que falha em pastas com parênteses (ex.: `ARK7ZION (ESCRITORIO)`). Por isso o `jest.setup.js` faz mock explícito de `expo-constants` e `expo-localization`.
