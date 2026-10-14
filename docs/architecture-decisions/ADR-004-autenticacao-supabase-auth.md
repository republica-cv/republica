# ADR-004 — Supabase Auth atrás de um adapter (substitui Auth.js)

- **Estado:** Aceite
- **Data:** 2026-10-11

## Problema

A especificação sugere Auth.js "ou equivalente seguro". O Auth.js é orientado para a web (cookies, Next.js) e não serve bem clientes nativos (Expo, Tauri), que precisam de tokens. Precisamos de MFA, gestão de sessões por dispositivo e revogação remota em todas as plataformas.

## Opções consideradas

1. **Auth.js:** fraco para mobile e desktop.
2. **Better Auth:** bom, mas seria mais um serviço quando o Supabase já inclui auth.
3. **Supabase Auth:** incluído no ADR-002; JWT; MFA TOTP; OAuth; SDK para web, React Native e JS genérico (Tauri); open source (GoTrue), por isso self-hostable.

## Decisão

**Supabase Auth**, sempre usado através de `packages/auth`, que expõe uma interface nossa (`signIn`, `signOut`, `getSession`, `onAuthChange`, `enrollMfa`…).

- A API verifica os JWT via JWKS e lê **papéis e permissões da nossa base de dados**, não de claims editáveis.
- Sessões e dispositivos registados também nas nossas tabelas (`sessions`, `devices`) para listar e revogar.
- Tokens: cookies `httpOnly` na web (via servidor Next), `expo-secure-store` no mobile, keychain do sistema operativo no desktop.

## Consequências

- Autenticação pronta sem implementar criptografia própria.
- O email de autenticação do Supabase tem limites de envio baixos; é preciso configurar SMTP próprio antes do lançamento.
- O RBAC é nosso; o Supabase só prova a identidade.

## Plataformas afetadas

Todas.

## Estratégia de migração

O adapter isola o fornecedor. Com Supabase self-hosted não muda nada. Com outro fornecedor, implementa-se o adapter e migram-se os hashes bcrypt.

## Impacto

- **Manutenção:** baixa.
- **Segurança:** MFA obrigatório para papéis administrativos; refresh tokens rotativos; revogação por dispositivo.
- **Performance:** a verificação do JWT é local (JWKS em cache), sem pedido extra por chamada.

## Notas de implementação (entrega 1.5)

- `@republica/auth` contém só o catálogo de permissões e as regras (`authorize`), sem dependência do fornecedor.
- O adapter do fornecedor vive em `apps/api/src/auth/`: verificação de tokens (`jose` + JWKS) e sessões (`auth.sessions`). Trocar de fornecedor = reescrever estes dois ficheiros.
- A revogação de sessões apaga a linha em `auth.sessions` (o papel `postgres` tem esse privilégio no Supabase). Como a API confirma a sessão em cada pedido autenticado, a revogação tem efeito imediato.
- Login com Apple: código preparado; ativação quando existir conta Apple Developer (obrigatória para a App Store de qualquer forma).
- **Desempenho:** a assinatura do token é verificada localmente (JWKS em cache), mas cada pedido autenticado faz 3 consultas leves à BD (sessão ativa, utilizador, papéis). É o custo da revogação imediata e dos papéis sempre atuais; uma cache curta (ex.: 30 s, Redis) pode ser acrescentada na Fase 6 se for necessário.

## Notas de implementação (entrega 1.7b, web)

- A interface `AuthGateway` vive em `@republica/auth/gateway` e a implementação Supabase em `@republica/auth/supabase` (o único ficheiro que conhece o fornecedor nas apps). O ponto de entrada principal de `@republica/auth` continua sem dependência do fornecedor.
- **Web:** login, MFA e recuperação correm em Server Actions; os tokens ficam em cookies `httpOnly`, `SameSite=Lax` e `Secure` fora de localhost. Nenhum cliente Supabase corre no navegador. O proxy do Next renova a sessão só quando existe cookie de autenticação, por isso as páginas públicas mantêm a cache (ISR).
- Um cookie-sinal sem dados (`republica_session=1`, não `httpOnly`) diz à interface que há sessão (topbar "Perfil"). Não dá acesso a nada: a API valida sempre token, sessão e papéis.
- Papéis com MFA obrigatório e sem fator ativo são enviados para `/perfil/seguranca` logo após o login. Com fator ativo, a sessão só passa a `aal2` depois do código; até lá as páginas privadas pedem a verificação.
- O user-agent do navegador é reencaminhado ao fornecedor, para a lista de sessões identificar o dispositivo (o pedido parte do servidor Next).
- **Limitação conhecida:** como o login parte do servidor, o limite de tentativas por IP do Supabase vê o IP do servidor. Antes do lançamento: limite próprio por IP + email (Redis) e Turnstile (ver pendentes do roadmap).
