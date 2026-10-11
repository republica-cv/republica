# ADR-009 — IA provider-agnostic com RAG em pgvector

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

O Assistente da República tem de responder só com base em documentos oficiais, citar fontes, nunca inventar posições e não ficar preso a um fornecedor de modelos.

## Opções consideradas

1. **Base vetorial dedicada (Pinecone, Qdrant):** mais um serviço e mais um custo.
2. **pgvector no Postgres existente:** já incluído no Supabase; filtragem com SQL normal (estado, versão, locale).
3. **Assistentes geridos por um fornecedor (file search):** dependência forte e menos controlo sobre as citações.

## Decisão

pgvector + pesquisa híbrida (vetorial + full-text). `packages/ai` define interfaces `ChatModel` e `EmbeddingModel` com adapters (Anthropic, OpenAI, outros), escolhidos por configuração. Limiar de relevância obrigatório: abaixo dele, resposta fixa "Não encontrei uma posição oficial documentada sobre esta questão." Detalhes em [ai.md](../ai.md).

## Consequências

- A qualidade depende dos documentos oficiais aprovados, que ainda não existem.
- Trocar o modelo de embeddings obriga a reindexar tudo; o modelo usado fica registado por bloco.
- Precisa de um conjunto de avaliação no CI.

## Plataformas afetadas

Todas (a interface de chat em cada uma; a lógica no servidor).

## Estratégia de migração

Para um VPS: pgvector existe em qualquer Postgres. Com volumes muito grandes, avaliar uma base vetorial dedicada atrás da mesma interface.

## Impacto

- **Manutenção:** um só armazenamento de dados.
- **Segurança:** só fontes aprovadas; sem ferramentas com efeitos; sem dados pessoais no prompt; rate limit apertado.
- **Performance:** índice HNSW; streaming da resposta; cache de perguntas frequentes.
