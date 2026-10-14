# API

Servidor: `apps/api` (Fastify + TypeScript). Base: `https://api.republica.cv/api/v1`. Especificação OpenAPI gerada a partir dos schemas Zod e servida em `/api/v1/docs` (fora de produção).

## Estado (entrega 1.4)

| Disponível                                  | Detalhe                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                               | Processo vivo (não toca na BD). Sem rate limit                                                                      |
| `GET /ready`                                | BD acessível; 503 `SERVICE_UNAVAILABLE` se não. Sem rate limit                                                      |
| `GET /api/v1/proposals`                     | Filtros `status` (só estados públicos), `sector`, `municipality` (slug), `priority`, `locale`; paginação por cursor |
| `GET /api/v1/proposals/:slug`               | Detalhe; rascunhos e propostas em revisão dão 404                                                                   |
| `GET /api/v1/posts`, `/posts/:slug`         | Notícias e artigos publicados; filtros `type`, `category`                                                           |
| `GET /api/v1/documents`, `/documents/:slug` | Documentos publicados com versões; filtros `category`, `tag`. A chave do ficheiro no Storage nunca sai              |
| `GET /api/v1/territory`                     | Ilhas e concelhos de Cabo Verde, por ordem (filtros de concelho). Cache 1 h                                         |
| `/api/v1/docs`                              | OpenAPI + Swagger UI, **só fora de produção**                                                                       |

**Garantias implementadas e testadas:**

- **Política de acesso obrigatória:** cada rota declara `config.access` (`public` ou `{ permission }`); uma rota sem política **impede o arranque**. Rotas com permissão são recusadas com 401 até a autenticação existir (entrega 1.5).
- **Formato de erro único** (`VALIDATION_ERROR` com o caminho do campo, `NOT_FOUND`, `RATE_LIMITED`…), mensagem em pt-PT ou en, sem stack traces nem SQL.
- **`x-request-id`** gerado no servidor em todas as respostas (ids enviados pelo cliente são ignorados).
- **Segurança HTTP:** Helmet (HSTS 2 anos, `nosniff`…), CORS só para origens configuradas, rate limit (100 pedidos/min por IP por defeito), logs sem `Authorization` nem cookies.
- **Contratos partilhados:** os schemas Zod de `@republica/validation` validam os pedidos **e** as respostas (um campo a mais ou com tipo errado falha antes de sair).

**Correr localmente:** `pnpm --filter @republica/api dev` (porta 4000, lê o `.env.local` da raiz). Documentação em http://localhost:4000/api/v1/docs.

**Produção:** imagem Docker em `apps/api/Dockerfile` (construída a partir da raiz). Bundle único com os packages `@republica/*`; corre como utilizador `node` (não root), com `HEALTHCHECK`. O CI constrói a imagem e testa `/health` dentro do contentor em cada push.

**Variáveis:** `DATABASE_URL` (obrigatória), `APP_ENV`, `PORT`, `HOST`, `LOG_LEVEL`, `CORS_ORIGINS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW`, `TRUST_PROXY` (true no Railway). Validadas no arranque, com mensagem clara se faltar algo.

## Tradução automática (entrega 1.6b, ADR-015)

| Rota                                                                          | O que faz                                                                                                                                |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/i18n/:lang/messages`                                             | Textos da interface traduzidos do português (`lang`: fr, es, de, it, nl, ru, ar, zh)                                                     |
| `?translate=<lang>` em `/proposals`, `/posts`, `/documents` (lista e detalhe) | Traduz só os campos de texto; nunca slugs, estados, valores ou ids. A resposta inclui `machineTranslation: { locale, provider, status }` |

`status`: `translated` · `partial` · `unavailable` (sem chave, limite diário ou falha do fornecedor — o texto fica em português). Variáveis: `GOOGLE_TRANSLATE_API_KEY`, `TRANSLATE_DAILY_CHAR_LIMIT` (por defeito 200 000).

## Recursos

```text
/auth           sessão, dispositivos, MFA (proxy para o adapter de auth)
/users          perfil próprio, preferências, exportação e eliminação de dados
/members        adesão e onboarding
/proposals      CRUD, versões, estado, guardar, seguir
/comments       polimórfico
/polls /consultations
/events         + inscrições
/posts          notícias e artigos
/documents      + versões, download
/datasets       + indicadores
/finance        transparência
/volunteers     + oportunidades, matching
/notifications  + preferências
/ai             conversas (fase 4)
/devices        lista e revogação
/sync           push e pull de operações
/admin          operações administrativas
/health /ready  fora de /api/v1
```

## Convenções

**Autenticação.** Header `Authorization: Bearer <JWT>`. O JWT é emitido pelo Supabase Auth e verificado pela API através do JWKS. A web usa cookies `httpOnly` geridos pelo servidor Next.js, que encaminha o token.

**Autorização.** Cada rota declara a permissão necessária, por exemplo `requirePermission('proposal:publish')`. A verificação acontece sempre no servidor, com os papéis lidos da nossa base de dados.

**Validação.** O body, a query e os params são validados com schemas Zod de `packages/validation`, os mesmos que os clientes usam.

**Erros.** Formato único, inspirado no RFC 9457:

```json
{
  "error": {
    "code": "PROPOSAL_NOT_FOUND",
    "message": "Proposta não encontrada.",
    "details": [],
    "requestId": "01J…"
  }
}
```

O `code` é estável e os clientes traduzem-no pela chave i18n. A `message` vem no idioma do header `Accept-Language`.

**Paginação.** Por cursor: `?limit=20&cursor=<opaco>` → `{ data: [], nextCursor }`.

**Filtros e ordenação.** `?status=public&municipality=<id>&sort=-publishedAt`.

**Idempotência.** Todos os `POST`, `PUT`, `PATCH` e `DELETE` aceitam o header `Idempotency-Key`. A fila offline envia-o sempre. As respostas ficam guardadas 24 h por chave.

**Concorrência.** Recursos editáveis devolvem `version`. As atualizações enviam `If-Match: <version>` e, se a versão já mudou, a API responde `409 Conflict` com a versão atual.

**Rate limiting.** Por IP e por utilizador, com limites mais apertados em auth, comentários e IA. Excesso → `429` com `Retry-After`.

**Versionamento.** Uma mudança incompatível dá origem a `/api/v2`. A v1 mantém-se durante um período de transição anunciado, porque há apps instaladas que não atualizam de imediato.

**Observabilidade.** Cada pedido tem `requestId`, logs estruturados (pino) e tracing (OpenTelemetry).

## Cliente

`packages/api` exporta um cliente tipado e hooks TanStack Query usados por todas as apps. Nenhuma app constrói pedidos HTTP à mão.
