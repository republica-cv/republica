# Segurança

Referências: OWASP ASVS nível 2, OWASP Top 10 (web e API), OWASP MASVS (mobile).

Enquadramento legal: lei de proteção de dados pessoais de **Cabo Verde** (autoridade de controlo: CNPD) e **RGPD** para utilizadores da diáspora na UE. Os dados ficam alojados na UE (Supabase, Vercel e Railway em regiões europeias). A validação jurídica fica a cargo de um jurista antes do lançamento.

Uma plataforma política é um alvo provável de ataques, desinformação e tentativas de expor quem participa. A regra base é: **proteger primeiro a identidade e a localização de quem participa.**

## Controlos transversais

| Área         | Controlo                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transporte   | HTTPS obrigatório, HSTS com preload, TLS 1.2+; ligação à base de dados com TLS verificado contra a CA do Supabase (nunca `rejectUnauthorized: false`) |
| Headers web  | CSP restritiva com nonces, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`                                |
| Autenticação | Supabase Auth (bcrypt), MFA TOTP (obrigatório para papéis administrativos), verificação de email                                                      |
| Sessões      | JWT de curta duração + refresh token rotativo; revogação por dispositivo; alerta de login num novo dispositivo                                        |
| Autorização  | RBAC verificado na API em todas as rotas; testes automáticos de permissões                                                                            |
| Validação    | Zod em todas as entradas; Prisma com consultas parametrizadas (sem SQL injection)                                                                     |
| XSS          | React escapa por defeito; conteúdo rico do CMS sanitizado no servidor; sem `dangerouslySetInnerHTML` sem sanitização                                  |
| CSRF         | Cookies `SameSite=Lax`, `httpOnly` e `Secure` + verificação de `Origin` nas mutações da web                                                           |
| Abuso        | Rate limiting, CAPTCHA que respeite a privacidade (ex.: Turnstile) no registo e em denúncias                                                          |
| Secrets      | Só em variáveis de ambiente e secrets do CI. A `service_role` do Supabase **nunca** sai do servidor                                                   |
| Auditoria    | `audit_logs` só acrescenta (append-only), para ações administrativas, de moderação, finanças e permissões                                             |
| Dependências | Dependabot, `pnpm audit`, CodeQL no CI                                                                                                                |
| Backups      | Supabase diário + `pg_dump` externo semanal; teste de restauro trimestral                                                                             |

### Exceções ao `pnpm audit`

O CI falha com vulnerabilidades `high` ou `critical`. Uma exceção (`pnpm.auditConfig.ignoreGhsas` no `package.json`) só é aceite quando, ao mesmo tempo:

- **não existe versão corrigida**;
- o risco foi analisado e é desprezável no nosso uso;
- fica registada aqui, com a data.

O alerta continua aberto no GitHub. **A exceção sai assim que houver correção**, no mesmo PR que atualiza a dependência.

| Aviso                                                                    | Pacote                      | Desde      | Porque é aceitável                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------ | --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) | `picomatch` ≤ 4.0.7 (ReDoS) | 2026-11-18 | Sem versão corrigida. Chega por ferramentas de desenvolvimento (lint, Vite) e pelo `@parcel/watcher` do `next-intl`, que observa ficheiros. Os padrões vêm sempre da nossa configuração, nunca de quem usa o site, por isso um atacante não consegue enviar o padrão malicioso que o ataque exige |

## Supabase: cuidados específicos

- **RLS ativo em todas as tabelas, sem políticas para `anon` ou `authenticated`.** Os clientes não acedem às tabelas; só a API o faz, com credenciais de servidor. Mesmo que a publishable key seja extraída de uma app, não dá acesso a dados.
- Buckets do Storage privados por defeito. Ficheiros públicos (documentos publicados) num bucket público separado. Uploads com URLs assinados emitidos pela API.
- O acesso direto à base de dados fica limitado ao IP do servidor da API quando o plano o permitir.
- **Registo direto desligado** (_Allow new users to sign up_): as contas só nascem pela API, com Turnstile e limites ([ADR-016](architecture-decisions/ADR-016-registo-de-contas.md)). A secret key só existe na API.

## Threat model por superfície

| Superfície                | Ameaças principais                                                                                                            | Mitigação                                                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web                       | XSS, CSRF, clickjacking, scraping de perfis                                                                                   | CSP, cookies seguros, perfis com visibilidade controlada                                                                                                                                                                                                                                                                                           |
| Mobile                    | Tokens extraídos, apps falsas, interceção                                                                                     | Tokens no Keychain/Keystore (`expo-secure-store`), certificado de assinatura verificado, sem secrets no bundle                                                                                                                                                                                                                                     |
| Desktop                   | Execução de código através da WebView, updates maliciosos                                                                     | Allowlist de capabilities do Tauri, CSP, updates assinados (chave Ed25519)                                                                                                                                                                                                                                                                         |
| API                       | Enumeração, abuso, escalada de privilégios                                                                                    | Rate limits, IDs UUID, verificação de permissões e de dono do recurso                                                                                                                                                                                                                                                                              |
| Registo de contas         | Contas falsas em massa, descobrir quem está registado, spam para terceiros, sequestro antecipado de conta                     | Turnstile verificado no servidor; 5 pedidos/h por IP e 3 emails/h por endereço; resposta igual exista ou não a conta; nada do formulário no email; **password escolhida só depois de confirmar o email** ([ADR-016](architecture-decisions/ADR-016-registo-de-contas.md))                                                                          |
| Membros                   | Exposição de quem é membro (opinião política), aprovações fora do território, autoaprovação                                   | Só a própria pessoa e quem aprova veem o pedido; consentimento explícito com versão; âmbito territorial verificado na API e `404` fora dele; ninguém decide o próprio pedido; auditoria de cada passo                                                                                                                                              |
| Comentários               | Spam e inundações, assédio, denúncias abusivas, retaliação contra quem denuncia                                               | Limite de 10 comentários/min e 20 denúncias/h; texto simples (sem HTML); uma denúncia por pessoa; **quem denunciou nunca é mostrado** (nem à moderação); decisões humanas com motivo e auditoria; suspensão só pela administração                                                                                                                  |
| Deep links                | Abrir a app com parâmetros maliciosos, sequestro de esquema                                                                   | Universal/App Links verificados por domínio; parâmetros validados com Zod; nunca executar ações sem confirmação                                                                                                                                                                                                                                    |
| Notificações              | Fuga de conteúdo no ecrã bloqueado                                                                                            | Conteúdo mínimo nas notificações push; detalhes só dentro da app                                                                                                                                                                                                                                                                                   |
| Sincronização             | Replay, operações forjadas                                                                                                    | Chave de idempotência + autenticação + autorização por operação                                                                                                                                                                                                                                                                                    |
| Armazenamento offline     | Dispositivo perdido ou partilhado                                                                                             | Guardar só conteúdo público e preferências; limpar no logout e na revogação remota                                                                                                                                                                                                                                                                 |
| Atualizações              | Supply chain                                                                                                                  | Builds reprodutíveis no CI, assinatura de código, EAS Update com assinatura de código                                                                                                                                                                                                                                                              |
| Votação vinculativa       | Quebra de sigilo, voto duplo, manipulação do caderno ou do apuramento, coação, sequestro de conta, app principal comprometida | Belenios (cifra no cliente, chave repartida, urna verificável); caderno congelado e auditado; separação de funções; revotação; **alojamento de voto isolado**; **MFA obrigatório para votar**; **cabine só em `vote.republica.cv`** (CSP restritiva, cookies isolados, nunca numa WebView); pentest antes do primeiro uso ([voting.md](voting.md)) |
| Verificação de identidade | Fuga de documentos e biometria, contas duplicadas                                                                             | Não guardamos imagens; HMAC do nº de documento; DPA com o fornecedor; DPIA antes de ativar ([ADR-013](architecture-decisions/ADR-013-verificacao-identidade-kyc.md))                                                                                                                                                                               |
| IA                        | Prompt injection através de documentos, fuga de dados                                                                         | Fontes só de documentos aprovados; o modelo não tem ferramentas com efeitos; sem dados pessoais no contexto                                                                                                                                                                                                                                        |

## Moderação e decisões sensíveis

As sugestões automáticas de moderação nunca aplicam suspensões ou remoções definitivas sem revisão humana. Todas as decisões ficam auditadas e o utilizador pode recorrer.

## Divulgação responsável

Haverá um `SECURITY.md` com o contacto para reportar vulnerabilidades, antes do lançamento público.
