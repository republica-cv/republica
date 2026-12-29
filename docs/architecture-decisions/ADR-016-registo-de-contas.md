# ADR-016 — Registo de contas pela API, com a password escolhida depois de confirmar o email

- **Estado:** Aceite (2026-11-19)
- **Data:** 2026-11-19

## Problema

A participação (Fase 2) precisa de contas criadas pelo público. O registo é o ponto mais atacado de uma plataforma: contas falsas em massa, uso do formulário para encher a caixa de correio de terceiros, descoberta de quem está registado e **sequestro antecipado de conta** (alguém regista primeiro o email de outra pessoa com uma password sua e fica com acesso quando a dona confirmar).

## Opções consideradas

1. **Registo direto no Supabase** (`signUp` com a chave pública), com o CAPTCHA nativo do Supabase.
   - O CAPTCHA nativo aplica-se também ao login e à recuperação de password, o que obriga as apps mobile e desktop a mostrar o Turnstile num WebView.
   - Os emails são do Supabase (texto e fornecedor menos controláveis).
   - Não há limites nossos por IP e por email.
   - Fica preso ao Supabase (ADR-002).
2. **Registo pela nossa API, com a password escolhida no formulário.** Resolve os pontos anteriores, mas mantém o sequestro antecipado: a password é escolhida por quem preenche, não por quem controla o email.
3. **Registo pela nossa API, com a password escolhida depois de confirmar o email.**

## Decisão

Opção 3.

- `POST /api/v1/auth/register` recebe nome, email, idioma, aceitação dos termos e o token do Turnstile, e faz o seguinte:
  1. Verifica o Turnstile no servidor.
  2. Aplica os limites: 5 pedidos por hora por IP e 3 emails por hora por endereço.
  3. Cria a conta por confirmar no fornecedor de autenticação (Supabase Admin, `generate_link`) com uma password aleatória que ninguém conhece.
  4. Cria a conta local: perfil, preferências, papel `USER`, consentimentos com a versão do texto e auditoria.
  5. Envia o email de confirmação **pelo nosso fornecedor (SMTP)**.
- **A resposta é sempre a mesma** (`202 check_email`), exista ou não uma conta. Se já existir uma conta confirmada, o email diz-o e aponta para entrar ou recuperar a password. Nunca envia outra ligação de confirmação.
- **Nenhum dado do formulário entra no email** (nem o nome). O registo não serve para enviar mensagens a terceiros.
- A ligação do email abre a web (`/confirmar-email`). A confirmação (`verifyOtp`) só acontece quando a pessoa carrega no botão: os antivírus de email que abrem as ligações automaticamente não gastam o token, que só serve uma vez. A seguir, a web pede a password. **Só quem controla a caixa de correio escolhe a password.**
- Pedir de novo com uma conta ainda por confirmar gera uma ligação nova, e a anterior deixa de valer.
- Se a BD falhar depois de criar a conta no fornecedor, a conta é apagada no fornecedor (não ficam contas sem perfil).
- **O registo público direto no Supabase fica desligado** (_Authentication → Sign In / Providers → Allow new users to sign up_). Sem isto, a chave pública permitiria contornar o Turnstile e os limites.
- Mobile e desktop abrem o registo na web (navegador do sistema). Depois, entra-se na app normalmente.

## Consequências

- **Configuração por ambiente:**
  - staging e produção precisam de `TURNSTILE_SECRET_KEY`, `SMTP_*` e `SUPABASE_SECRET_KEY`. Sem eles, o registo responde `503` e o resto da API funciona.
  - Em desenvolvimento, sem Turnstile não há CAPTCHA e, sem SMTP, o email (com a ligação) aparece no log da API.
- **Dependência externa:** um fornecedor de email com o DNS de `republica.cv` (SPF, DKIM, DMARC), já previsto para a Fase 2.
- O limite por endereço vive em memória (uma instância). Com várias instâncias passa para Redis (Fase 6).
- As contas que nunca são confirmadas ficam por limpar: falta uma tarefa periódica que apague, ao fim de 7 dias, as contas por confirmar no fornecedor e na BD.
- Os textos de termos e privacidade aceites no registo são **provisórios** (`LEGAL_TEXT_VERSION`) até haver textos aprovados por jurista. Mudar o texto obriga a mudar a versão.
- Há uma pequena diferença de tempo de resposta entre "conta nova" e "conta já existente". Aceita-se: a resposta e os códigos são iguais, e o limite por IP restringe a descoberta em massa.

## Atualização (2026-12-29): a recuperação de password também sai da nossa API

O email de recuperação era enviado pelo Supabase, com o servidor de email dele, e na staging falhava («Error sending recovery email»). A web escondia o erro e dizia que o email tinha seguido. Passa a seguir o mesmo princípio do registo: `POST /auth/password-reset` gera uma ligação de uso único (`generate_link`, a mesma de «Entrar com Google») e envia-a pelo nosso SMTP, com os textos de `@republica/localization`. A página da ligação só gasta o token quando a pessoa carrega no botão, e a resposta é sempre a mesma, exista ou não a conta.
