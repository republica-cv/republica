# Configurar o Supabase (desenvolvimento)

Guia passo a passo para criar o projeto `republica-dev` e ligar o monorepo a ele. Demora cerca de 15 minutos.

> O painel do Supabase muda de vez em quando. Se um botão tiver outro nome, procura pelo equivalente; os conceitos mantêm-se.

## Passo 1 — Criar a conta

1. Abre **https://supabase.com** e clica em **Start your project** (ou **Sign in**).
2. Entra com **GitHub** (recomendado: a mesma conta do repositório) ou com email.
3. Se te pedir para criar uma **organização**, usa o nome `REPÚBLICA`, tipo **Personal** ou **Company**, plano **Free**.

## Passo 2 — Criar o projeto

1. Clica em **New project**.
2. Preenche:

| Campo             | Valor                                              |
| ----------------- | -------------------------------------------------- |
| Organization      | `REPÚBLICA`                                        |
| Project name      | `republica-dev`                                    |
| Database password | Clica em **Generate a password**                   |
| Region            | **Central EU (Frankfurt)** ou **West EU (London)** |
| Plan              | **Free**                                           |

3. **Antes de continuar, guarda a password da base de dados** num gestor de passwords (Bitwarden, 1Password, o do navegador…). Vais precisar dela no passo 5 e o Supabase não volta a mostrá-la (só permite gerar outra).
4. Clica em **Create new project** e espera 1 a 2 minutos até o projeto ficar pronto.

## Passo 3 — Criar o ficheiro `.env.local`

Na pasta do projeto `Republica`:

- **No VS Code:** clica com o botão direito em `.env.example` → **Copy**, depois botão direito na pasta → **Paste**, e muda o nome da cópia para `.env.local`.
- **Ou no terminal (PowerShell):** `Copy-Item .env.example .env.local`

O `.env.local` está no `.gitignore`: **nunca vai para o GitHub**.

## Passo 4 — URL e chaves da API

No painel do Supabase, dentro do projeto `republica-dev`:

1. Vai a **Project Settings** (ícone de engrenagem, em baixo à esquerda) → **Data API** (ou **API**).
   - Copia o **Project URL** (`https://xxxxxxxx.supabase.co`) para `SUPABASE_URL`.
2. Vai a **Project Settings → API Keys**.
   - **Publishable key** (`sb_publishable_…`) → `SUPABASE_PUBLISHABLE_KEY`.
   - **Secret key** (`sb_secret_…`): clica em **Reveal** e copia para `SUPABASE_SECRET_KEY`.
   - Se só vires chaves chamadas `anon` e `service_role` (separador **Legacy API keys**): `anon` → `SUPABASE_PUBLISHABLE_KEY`, `service_role` → `SUPABASE_SECRET_KEY`.
3. Preenche `SUPABASE_JWKS_URL` com o teu Project URL seguido de `/auth/v1/.well-known/jwks.json`.
   Exemplo: `https://xxxxxxxx.supabase.co/auth/v1/.well-known/jwks.json`

> ⚠️ A **secret key** dá acesso total à base de dados. Nunca a coles no chat, em emails, em capturas de ecrã nem em código.

## Passo 5 — Ligações à base de dados

1. No topo do painel do projeto, clica em **Connect**.
2. Escolhe o tipo **ORMs** → **Prisma**, se existir; senão usa o separador **Connection string**.
3. Copia as duas ligações:

| Variável       | Qual escolher          | Como reconhecer                             |
| -------------- | ---------------------- | ------------------------------------------- |
| `DATABASE_URL` | **Transaction pooler** | porta **6543**, host `…pooler.supabase.com` |
| `DIRECT_URL`   | **Session pooler**     | porta **5432**, host `…pooler.supabase.com` |

4. Em ambas, substitui `[YOUR-PASSWORD]` pela password do passo 2.
5. No fim da `DATABASE_URL` acrescenta `?pgbouncer=true`.

Exemplo do formato (valores inventados):

```env
DATABASE_URL=postgresql://postgres.abcdefgh:MinhaPass123@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://postgres.abcdefgh:MinhaPass123@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
```

**Se a password tiver símbolos**, substitui-os na URL:

| Símbolo | Escreve |
| ------- | ------- |
| `@`     | `%40`   |
| `#`     | `%23`   |
| `/`     | `%2F`   |
| `:`     | `%3A`   |
| `?`     | `%3F`   |
| `&`     | `%26`   |
| `%`     | `%25`   |

Porquê o _Session pooler_ e não a _Direct connection_? A ligação direta do Supabase só funciona por IPv6, e muitas redes domésticas em Cabo Verde e na Europa só têm IPv4. O Session pooler funciona em ambas.

## Passo 6 — Guardar e confirmar

1. Guarda o `.env.local`.
2. As restantes variáveis (email, push, IA, S3, Sentry…) **ficam vazias por agora**; são preenchidas nas fases em que forem precisas.
3. Diz "pronto" no chat. Eu testo a ligação **sem mostrar nenhuma chave no ecrã**.

## Passo 7 — Endereços de regresso do login (recuperar password)

O email "recuperar password" leva o utilizador de volta ao site. O Supabase só aceita endereços autorizados.

1. No painel: **Authentication → URL Configuration**.
2. **Site URL**: `http://localhost:3000` (em produção: `https://republica.cv`).
3. Em **Redirect URLs**, carregar em **Add URL** e acrescentar:
   - `http://localhost:3000/auth/callback`
   - `https://republica.cv/auth/callback` (produção; pode ficar já)
4. **Save**.

## Passo 7b — Desligar o registo direto (contas só pela API)

As contas novas são criadas pela API, com CAPTCHA e limites ([ADR-016](architecture-decisions/ADR-016-registo-de-contas.md)). Com o registo direto ligado, qualquer pessoa podia criar contas com a chave pública e contornar essas proteções.

1. No painel: **Authentication → Sign In / Providers**.
2. Desligar **Allow new users to sign up**.
3. **Save changes**.

O login, a recuperação de password e o registo pela API continuam a funcionar.

O fornecedor **Google** desta página também fica **desligado**. «Continuar com Google» é tratado pela nossa API, com o cliente OAuth da Google Cloud ([ADR-017](architecture-decisions/ADR-017-entrar-com-google.md)). O Supabase não precisa de o conhecer.

## Passo 8 — Armazenamento de ficheiros (PDFs dos documentos)

Os PDFs ficam num espaço **privado**: ninguém os abre diretamente. A API entrega-os só quando o documento está publicado, através de ligações temporárias (5 minutos).

1. No painel: **Storage → New bucket**.
   - Nome: `republica-private`
   - **Public bucket: desligado** (privado).
   - **Create bucket**.
2. **Storage → S3 Configuration** (ou **Project Settings → Storage**):
   - confirmar que **S3 protocol connection** está ligado;
   - copiar o **Endpoint** e a **Region**.
3. Na mesma página, **New access key** → descrição `republica-api` → **Create**. Copiar o **Access key ID** e o **Secret access key** (o segredo só aparece uma vez).
4. No `.env.local`, preencher (sem aspas):

```
S3_ENDPOINT=<Endpoint copiado>
S3_REGION=<Region copiada>
S3_ACCESS_KEY_ID=<Access key ID>
S3_SECRET_ACCESS_KEY=<Secret access key>
```

A chave secreta é só do servidor (API): nunca vai para o site, o painel ou as apps.

## Resumo do que deve ficar preenchido

```env
SUPABASE_URL=https://….supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
SUPABASE_SECRET_KEY=sb_secret_…
SUPABASE_JWKS_URL=https://….supabase.co/auth/v1/.well-known/jwks.json
DATABASE_URL=postgresql://…:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://…:5432/postgres
```

## Problemas comuns

| Sintoma                             | Causa provável                                                     | Solução                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `password authentication failed`    | Password errada ou com símbolos não codificados                    | Rever o passo 5 (tabela de símbolos) ou gerar nova password em **Project Settings → Database → Reset database password** |
| `Can't reach database server`       | Projeto pausado (plano Free após 1 semana sem uso) ou porta errada | No painel, **Restore project**; confirmar 6543 / 5432                                                                    |
| `prepared statement already exists` | Falta `?pgbouncer=true` na `DATABASE_URL`                          | Acrescentar no fim                                                                                                       |
