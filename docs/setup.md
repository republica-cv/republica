# Setup do ambiente de desenvolvimento

> Estado: monorepo (1.1), design system (1.2) e base de dados (1.3) prontos. As apps ainda não existem; esta página é atualizada a cada entrega.

## Requisitos

| Ferramenta                                     | Versão   | Uso                                                                 |
| ---------------------------------------------- | -------- | ------------------------------------------------------------------- |
| Node.js                                        | ≥ 22 LTS | Todo o monorepo                                                     |
| pnpm                                           | ≥ 9      | Gestor de pacotes                                                   |
| Git                                            | recente  | Controlo de versões                                                 |
| Rust (rustup)                                  | stable   | Desktop (Tauri)                                                     |
| Windows: VS Build Tools 2022 (C++) + WebView2  | —        | Compilar o Tauri em Windows                                         |
| macOS: Xcode Command Line Tools                | —        | Tauri e iOS                                                         |
| Linux: `webkit2gtk`, `libayatana-appindicator` | —        | Tauri em Linux                                                      |
| Expo Go (no telemóvel)                         | —        | Testar o mobile sem emulador                                        |
| Docker                                         | opcional | Não é necessário: desenvolvemos contra um projeto Supabase na cloud |

## Passos

```bash
git clone <repo> republica
cd republica
pnpm install
cp .env.example .env.local      # preencher com os valores do projeto Supabase de desenvolvimento
pnpm db:migrate                 # aplica migrações Prisma
pnpm db:seed                    # dados DEMO
pnpm dev                        # arranca api + web + admin + cívica
```

Por aplicação:

```bash
pnpm --filter @republica/api dev
pnpm --filter @republica/web dev
pnpm --filter @republica/mobile start     # ler o QR code com o Expo Go
pnpm --filter @republica/desktop tauri dev
```

## Supabase de desenvolvimento

1. Criar um projeto em supabase.com, região UE (Frankfurt ou Londres).
2. Copiar para `.env.local`: URL do projeto, publishable key, secret key (**só no servidor**) e connection strings (transaction e session pooler). Guia passo a passo em [supabase-setup.md](supabase-setup.md).
3. O plano Free pausa o projeto após 1 semana sem uso. Basta reativá-lo no painel.
4. **Nunca alterar tabelas no painel.** Todas as mudanças são migrações Prisma (ver [database.md](database.md)).

## Variáveis de ambiente

O ficheiro `.env.example` lista todas as variáveis, sem valores reais. Há quatro ambientes: `development`, `test`, `staging` e `production`. Os secrets de staging e produção vivem no GitHub Actions e no hosting, nunca no repositório.

## Máquina de referência

O desenvolvimento inicial é feito num i5 com 16 GB de RAM. Recomendações:

- Builds mobile via **EAS na cloud**, e testes com Expo Go num telemóvel real em vez de emulador.
- Correr as apps uma de cada vez quando o Tauri estiver a compilar.

## Correr a web e o painel localmente

```bash
pnpm --filter @republica/api dev     # API em http://localhost:4000 (lê o .env.local)
pnpm --filter @republica/web dev     # site em http://localhost:3000
pnpm --filter @republica/web test:e2e  # E2E (Playwright) contra uma API simulada
pnpm --filter @republica/admin dev   # painel (CMS) em http://localhost:3001
pnpm --filter @republica/admin test:e2e  # E2E do painel (mesma API simulada)
pnpm --filter @republica/civic dev   # espaço cívico em http://localhost:3002 (docs/civic.md)
pnpm --filter @republica/civic test:e2e  # E2E do espaço cívico (mesma API simulada)
```

O painel exige uma conta com papel editorial e **verificação em dois passos (MFA)**. Na primeira entrada, a conta é levada a ativar o MFA com uma aplicação autenticadora (Google Authenticator, Microsoft Authenticator, Aegis…).

Na primeira vez: `pnpm --filter @republica/web exec playwright install chromium`.

## Comandos disponíveis

| Comando                                      | O que faz                                                 |
| -------------------------------------------- | --------------------------------------------------------- |
| `pnpm install`                               | Instala todas as dependências do monorepo                 |
| `pnpm check`                                 | Formatação + lint + typecheck + testes (o mesmo que o CI) |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Cada verificação isolada (via Turborepo, com cache)       |
| `pnpm format`                                | Formata tudo com Prettier                                 |
| `pnpm build`                                 | Build de todos os packages e apps                         |

O TypeScript está fixado na versão 6.0 ([ADR-014](architecture-decisions/ADR-014-typescript-6.md)).
