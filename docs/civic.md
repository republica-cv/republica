# Espaço cívico (`apps/civic`)

O `apps/civic` é uma app web própria, separada do site, em **`civica.republica.cv`**. Junta a participação "avançada": hoje, as **consultas**; mais tarde, as **assembleias** e a **votação vinculativa** (Fase 2B, [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md)).

## Estado (entrega 2.12a)

| Área        | O que faz                                                                                                                                                                                            |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Início      | Consultas abertas (com sessão, cada uma diz se já respondeu ou se é de outro território) e o espaço das assembleias                                                                                  |
| Consultas   | Abertas e fechadas; questionário **sem JavaScript** com erros por pergunta; resultados indicativos quando fecham. Os mesmos dados, regras e textos da web (`/agora/consultas`); flag `consultations` |
| Assembleias | Só o espaço, vazio. O modelo (convocatória, quórum, ordem de trabalhos, atas) chega quando o movimento definir as regras                                                                             |
| Conta       | Entrar com a conta da REPÚBLICA (password e, se ativo, o código do segundo fator). Criar conta, recuperar a password e ativar o MFA fazem-se no site                                                 |

As regras vivem na API, como sempre: o espaço cívico só lê e envia formulários. A leitura do formulário das consultas e o resultado no URL são partilhados com a web (`consultationAnswersFromForm`, `encodeConsultationErrors` e `consultationOutcomeFrom` em `@republica/validation`).

## Segurança

- **CSP estrita por pedido** (`src/proxy.ts` e `src/lib/csp.ts`): scripts só com o _nonce_ desse pedido (`'strict-dynamic'`), tudo o resto só da própria origem, `frame-ancestors 'none'`, `form-action 'self'`. Nada de terceiros: sem analytics, fontes ou scripts externos. Por isso, todas as páginas são dinâmicas.
- **Sessão em cookies httpOnly** presos a este subdomínio (sem `Domain`): nada é partilhado com o site nem com `vote.republica.cv`. Quem entra no site tem de entrar também aqui.
- `X-Robots-Tag: noindex` (os conteúdos públicos são indexados no site), `Cache-Control: private, no-store`, HSTS, `X-Frame-Options: DENY`.
- Contas com papel na equipa e sem segundo fator são enviadas para ativar o MFA no site.

## Idioma

Português ou inglês, conforme o navegador (como no computador): um navegador em inglês abre em inglês; qualquer outro, em português. Os textos estão em `packages/localization` (`civic.*` e os mesmos `consultations.*` da web).

## Correr e testar

```bash
pnpm --filter @republica/civic dev       # http://localhost:3002 (API em 4000)
pnpm --filter @republica/civic test:e2e  # E2E (Playwright) contra a API simulada da web
```

Variáveis: `CIVIC_URL` (endereço deste espaço; em HTTPS, cookies `Secure` e `upgrade-insecure-requests`), `PUBLIC_WEB_URL` (ligações para o site), `PUBLIC_API_URL` ou `API_INTERNAL_URL`, `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`. Em desenvolvimento, lê-as do `.env.local` da raiz.

## Ligações

O site liga para o espaço cívico nas consultas (lista e cada consulta, "Abrir no espaço cívico") quando `CIVIC_URL` está definido na web. Sem ele, não aparece nenhuma ligação.

## Telemóvel e computador

As consultas continuam dentro das apps (2.7c). Quando chegar a cabine de voto (2B), as apps abrem-na no navegador do sistema, nunca numa WebView (ADR-012).
