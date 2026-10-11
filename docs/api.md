# API

Servidor: `apps/api` (Fastify + TypeScript). Base: `https://api.republica.cv/api/v1`. Especificação OpenAPI gerada a partir dos schemas Zod e servida em `/api/v1/docs` (fora de produção).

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
