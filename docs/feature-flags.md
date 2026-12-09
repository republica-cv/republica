# Feature flags

Ligar e desligar funcionalidades **sem publicar uma nova versão** das apps (web, mobile, desktop). Servem para lançar aos poucos (primeiro em staging, depois a uma percentagem de pessoas) e para desligar depressa algo que corre mal.

> Uma flag **só decide o que a interface mostra**. Nunca substitui a autorização: a API continua a verificar sessão e permissões em cada pedido. Desligar a flag `voting.binding` esconde o ecrã de votação, mas quem fizer o pedido à mão recebe `403` da API.

## Como funciona

```
feature_flags (BD) ──► @republica/feature-flags (avaliação) ──► GET /api/v1/flags ──► { flags: { chave: true|false } }
        ▲                                                                                  │
painel /funcionalidades (PATCH, com auditoria)                         web · mobile · desktop (desligada se falhar)
```

- As **regras ficam no servidor**. Os clientes recebem só `chave → ligada` para o seu contexto: nunca as regras nem as descrições.
- A avaliação está em [`packages/feature-flags`](../packages/feature-flags/src/index.ts): pura e determinística, testada à parte.
- **Falha fechada:** regras inválidas, API indisponível, sem rede ou ainda a carregar → **desligada**.

## Regras

Todas opcionais e cumulativas. Uma flag ligada **sem regras** vale para todas as pessoas, em todas as plataformas. Com regras, todas têm de se cumprir.

| Regra          | Exemplo                   | Notas                                                                                                                        |
| -------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `environments` | `["staging"]`             | Ambiente da API (`APP_ENV`): `development`, `test`, `staging`, `production`.                                                 |
| `platforms`    | `["ios", "android"]`      | Plataforma que o cliente indica: `web`, `pwa`, `ios`, `android`, `windows`, `macos`, `linux`. Sem plataforma, não se cumpre. |
| `roles`        | `["MEMBER", "VOLUNTEER"]` | Papéis **ativos nesta sessão**: os administrativos só contam com MFA (como nas permissões). Exige sessão.                    |
| `percentage`   | `10`                      | De 0 a 100, só para pessoas com sessão. A mesma pessoa fica sempre do mesmo lado (hash FNV-1a de `chave:utilizador`).        |

O esquema Zod (`flagRulesSchema` em `@republica/validation`) rejeita chaves desconhecidas e valores fora do domínio.

## API

| Método e rota                    | Acesso                                        | O que faz                                                                                                          |
| -------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/flags?platform=`    | Público; identifica quem pede se houver token | `{ flags: { chave: boolean } }`. Sem sessão: `Cache-Control: public, max-age=60`. Com sessão: `private, no-store`. |
| `GET /api/v1/admin/flags`        | `feature_flag:manage` (com MFA)               | Todas as flags com descrição e regras.                                                                             |
| `PATCH /api/v1/admin/flags/:key` | `feature_flag:manage` (com MFA)               | Muda `enabled` e/ou `rules`. Regista `feature_flag.update` em `audit_logs` (antes e depois).                       |

`GET /flags` usa a política de acesso `'optional'`: um token inválido ou expirado conta como anónimo, nunca dá erro.

## Nas apps

| App     | Como usar                                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web     | `getPublicFlags()` em [`apps/web/src/lib/flags.ts`](../apps/web/src/lib/flags.ts) (não lê cookies: a página continua em cache); `getFlags(locale)` quando a flag depende de quem pede. `isFlagOn(flags, 'agora')`. |
| Mobile  | `useFlag('agora')` em [`apps/mobile/src/lib/flags.ts`](../apps/mobile/src/lib/flags.ts) (plataforma `ios`/`android`).                                                                                              |
| Desktop | `useFlag('agora')` em [`apps/desktop/src/lib/flags.ts`](../apps/desktop/src/lib/flags.ts) (plataforma pelo WebView: `windows`, `macos`, `linux`).                                                                  |

Mobile e desktop guardam o resultado 5 minutos (TanStack Query) e voltam a pedir ao entrar ou sair da sessão.

## Gerir no painel

Em **Funcionalidades** (`/funcionalidades` no admin), visível só a quem tem `feature_flag:manage` (Super administrador e Administrador, com MFA). Para cada flag: ligar/desligar e as regras. Cada gravação fica no registo de auditoria.

As alterações chegam às apps **em poucos minutos**: até 60 s nas caches partilhadas (pedidos sem sessão) e até 5 min nas apps abertas.

## Criar uma flag nova

1. Escolher a chave: minúsculas, números, `.` e `-` (ex.: `agora.grupos`). Agrupar por área.
2. Acrescentá-la a `FEATURE_FLAGS` em [`packages/database/prisma/seed.ts`](../packages/database/prisma/seed.ts), **desligada** e com uma descrição clara. O seed cria-a uma vez; depois só atualiza a descrição (não desfaz o que se mudou no painel).
3. No código, esconder a funcionalidade com `isFlagOn`/`useFlag`. A API continua a proteger as rotas com permissões.
4. Quando a funcionalidade estiver estável e ligada para todos, **retirar a flag** do código e da BD (as flags são temporárias, não configuração permanente).

## Flags atuais

| Chave                | Estado inicial          | Para quê                                                                     |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `pwa.install-prompt` | Ligada                  | Convite para instalar a PWA                                                  |
| `agora`              | Ligada fora de produção | Ágora: debates e grupos (2.8), até haver regras de participação publicadas   |
| `events`             | Ligada fora de produção | Agenda: eventos e inscrições (2.9), até haver eventos reais da equipa        |
| `volunteering`       | Ligada fora de produção | Voluntariado com matching (2.10), até haver oportunidades reais              |
| `territory`          | Ligada fora de produção | Território e Diáspora (3.3), até haver núcleos e comunidades reais           |
| `transparency`       | Ligada fora de produção | Transparência (3.2), até haver contas reais confirmadas                      |
| `observatory`        | Ligada fora de produção | Observatório (3.1), até haver indicadores reais com fonte                    |
| `ai.assistant`       | Desligada               | Assistente da República (Fase 4)                                             |
| `voting.binding`     | Desligada               | Votação vinculativa (Fase 2B)                                                |
| `comments`           | Ligada fora de produção | Comentários nas propostas (2.4), até haver regras de participação publicadas |
| `polls`              | Ligada fora de produção | Sondagens (2.6), idem                                                        |
| `consultations`      | Ligada fora de produção | Consultas sobre propostas (2.7), idem                                        |
