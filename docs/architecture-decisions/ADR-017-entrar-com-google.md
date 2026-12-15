# ADR-017 — Entrar com Google pela API, sem o fornecedor do Supabase

- **Estado:** Aceite (2026-12-15)
- **Data:** 2026-12-15

## Problema

Muitas pessoas preferem entrar com a conta Google em vez de criar mais uma password. A forma habitual no Supabase (_Authentication → Providers → Google_) tem três problemas aqui:

- **Cria contas sozinha.** Com o fornecedor Google ligado, o Supabase cria a conta no primeiro login. Assim contorna o registo pela API (ADR-016): não há aceitação dos termos com versão, nem consentimentos, nem perfil, papel ou auditoria na nossa BD.
- **Prende ao Supabase.** O cliente OAuth, o endereço de regresso e a troca do código ficam configurados no painel do Supabase, o que dificulta a mudança para um servidor próprio (ADR-002).
- **Mostra o domínio do Supabase.** O regresso da Google passa por `*.supabase.co`, e o ecrã da Google mostra esse domínio em vez de `republica.cv`.

## Opções consideradas

1. **Fornecedor Google do Supabase** (`signInWithOAuth`). É o mais rápido, mas tem os três problemas acima.
2. **Google Identity Services no navegador** (botão da Google com `id_token`). Obriga a carregar scripts da Google em todas as páginas de entrada (privacidade e CSP), e o `id_token` passa pelo navegador.
3. **OAuth pelo nosso servidor:** a web envia a pessoa para a Google, e a API troca o código com a chave secreta e decide se abre a sessão ou cria a conta.

## Decisão

Opção 3.

- **Ida:** `GET /auth/google` (web) gera o `state`, a prova PKCE (S256) e o `nonce`. Guarda-os num cookie httpOnly de 10 minutos, limitado a `/auth/google`, e redireciona para a Google com `scope=openid email profile`.
- **Regresso:** `GET /auth/google/callback` (web) confirma o `state`, apaga o cookie (só serve uma vez) e entrega o código à API.
- **`POST /api/v1/auth/google`** (API, 20 pedidos por hora por IP):
  1. Só aceita o endereço de regresso do nosso site (`PUBLIC_WEB_URL/auth/google/callback`). Fora de staging e produção aceita também `http://localhost:<porta>`.
  2. Troca o código na Google com a chave secreta e a prova PKCE. Verifica o `id_token` (assinatura, emissor, audiência e `nonce`) e exige `email_verified`.
  3. **Se já existe conta com esse email**, abre a sessão: confirma o email se ainda estava por confirmar (a Google já o confirmou) e devolve um token de uso único (`generate_link` do Supabase Admin, nunca enviado por email). O servidor da web troca-o logo por uma sessão em cookies httpOnly.
  4. **Se não existe conta**, devolve um **bilhete** assinado (HS256, 15 minutos) com a identidade verificada. A chave do bilhete deriva da `SUPABASE_SECRET_KEY` (HMAC), por isso não é preciso configuração nova.
- **Conta nova:** a web guarda o bilhete num cookie httpOnly e mostra `/criar-conta/google`, com o nome (editável) e a aceitação dos termos. `POST /api/v1/auth/google/complete` (10 pedidos por hora por IP) cria a conta já confirmada, com uma password aleatória que ninguém conhece. Depois cria a conta local com as mesmas regras do registo (perfil, preferências, papel `USER`, consentimentos e auditoria, com o método `google`) e abre a sessão. Se a BD falhar, a conta é apagada no fornecedor.
- **Depois de entrar**, aplica-se o mesmo que no login por password: se a conta tem segundo fator, pede-se o código; se o papel exige MFA e ainda não há fator, a pessoa vai ativá-lo.
- **O fornecedor Google do Supabase fica desligado**, e o registo direto também (ADR-016). O Supabase não precisa de saber que existe Google.
- O botão só aparece quando há cliente OAuth configurado. Sem ele, a API responde `503` e `/auth/google` volta a `/entrar`.

## Consequências

- **Configuração por ambiente:**
  - API: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` e `SUPABASE_SECRET_KEY`.
  - Web: `GOOGLE_OAUTH_CLIENT_ID` (público).
  - Google Cloud: um cliente OAuth do tipo «Aplicação Web», com os endereços de regresso de cada ambiente (`https://staging.republica.cv/auth/google/callback`, `https://republica.cv/auth/google/callback` e, em desenvolvimento, `http://localhost:3010/auth/google/callback`). O ecrã de consentimento precisa de ser publicado (de «Em teste» para «Em produção») antes de abrir ao público.
- **Ligação por email:** quem entra com Google numa conta que já existe com o mesmo email entra nessa conta. Isto é seguro porque a Google só devolve `email_verified` para emails que confirmou. Quem criou a conta com Google pode definir uma password pela recuperação.
- **Mudança de servidor (ADR-002):** o fluxo OAuth é todo nosso. Ao sair do Supabase, só mudam os quatro métodos do `AccountProvider` (`findByEmail`, `createConfirmed`, `confirmEmail` e `signInToken`).
- **Só na web, por agora.** O telemóvel e o computador continuam a entrar com email e password. Entrar com Google nas apps instaladas (navegador do sistema e ligação de regresso à app) fica para quando houver as ligações das apps (2.11) e as contas das lojas.
- O identificador da conta Google (`sub`) ainda não é guardado. A ligação é só pelo email. Se um dia for preciso desligar a Google de uma conta, ou lidar com emails que mudam na Google, guarda-se o `sub` numa tabela própria.
- `findByEmail` usa a pesquisa de utilizadores do Supabase Admin, que procura por parte do email (até 50 resultados) e confirma a igualdade a seguir. Chega para o volume previsto. Com muitas contas parecidas, passa a usar a nossa BD.
