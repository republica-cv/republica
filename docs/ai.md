# Assistente da República (IA)

Decisão: [ADR-009](architecture-decisions/ADR-009-ia-provider-agnostic-rag.md). Implementação em `packages/ai` e nas rotas `/api/v1/ai` do `apps/api`. Previsto para a **Fase 4**.

## Regra fundamental

O assistente responde **apenas** com base em fontes aprovadas: manifesto, programa, propostas publicadas, documentos oficiais e dados aprovados. **Nunca inventa posições políticas.**

Quando não há fonte suficiente, responde exatamente (traduzido conforme o idioma):

> "Não encontrei uma posição oficial documentada sobre esta questão."

## Arquitetura RAG

```text
INGESTÃO (worker)
documento aprovado (ai_sources, status = approved)
 → extração de texto (PDF/MD/HTML)
 → divisão em blocos (~800 tokens, sobreposição de ~100, respeitando secções)
 → embeddings → ai_chunks (pgvector) + metadados: documento, versão, secção, data, locale

PERGUNTA
pergunta → moderação de entrada
 → pesquisa híbrida: vetorial (HNSW) + full-text (tsvector), fusão por RRF
 → filtro: só blocos de fontes aprovadas e versões em vigor
 → limiar de relevância; abaixo do limiar → resposta "não encontrei"
 → prompt com os blocos numerados + instruções: só usar estes blocos, citar [n]
 → modelo → verificação: cada afirmação tem citação válida?
 → resposta { texto, fontes: [{documento, secção, data, url}] }
```

## Formato da resposta

```text
Resposta (com marcadores [1], [2])
Fontes
  [1] Programa 2026 · §3.2 Fiscalidade · 2026-03-01 · link
  [2] Proposta "…" · versão 4 · 2026-05-12 · link
```

## Provider-agnostic

`packages/ai` define interfaces (`ChatModel`, `EmbeddingModel`) com adapters para Anthropic, OpenAI e outros. O fornecedor e o modelo escolhem-se por variável de ambiente.

**Atenção:** mudar o modelo de embeddings obriga a recalcular todos os embeddings. Fica registado em `ai_chunks.embedding_model`.

## Privacidade

- As conversas só são guardadas e sincronizadas se o utilizador o permitir. Por defeito, ficam só no dispositivo.
- O utilizador pode apagar conversas individualmente ou todas.
- Dados pessoais não são enviados ao fornecedor do modelo. As perguntas não são usadas para criar perfis políticos.
- Contratos com fornecedores sem retenção nem treino com os nossos dados, onde disponível.

## Qualidade e avaliação

- Conjunto de perguntas de teste com respostas esperadas e fontes esperadas, incluindo perguntas **sem** resposta oficial, que devem dar "não encontrei".
- Corre no CI a cada mudança de prompt, modelo ou chunking.
- Métricas: precisão das citações, taxa de "não encontrei" correta, latência, custo por resposta.

## Pré-requisitos

Documentos oficiais aprovados pelo movimento. Sem eles o assistente não tem com que responder. O admin terá um ecrã "Fontes de IA" para aprovar e retirar documentos.
