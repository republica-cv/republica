# ADR-010 — Pesquisa: Postgres full-text primeiro, Meilisearch depois

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

A pesquisa global abrange propostas, documentos, notícias, eventos, municípios e mais. A especificação sugere OpenSearch ou Meilisearch, mas no início o volume é pequeno e não há infraestrutura própria.

## Opções consideradas

1. **Meilisearch desde o início:** ótima experiência, mas é mais um serviço a alojar e a sincronizar.
2. **OpenSearch:** pesado demais para esta fase.
3. **Postgres full-text (`tsvector` em português + `unaccent` + `pg_trgm`):** sem infraestrutura extra.

## Decisão

Opção 3 nas Fases 1 a 5, atrás da interface `packages/search` (`search(query, filtros)`). Migrar para **Meilisearch** quando a qualidade ou a latência o justificarem (Fase 6), implementando o mesmo adapter.

## Consequências

- Pesquisa funcional desde a Fase 1 sem custos.
- A tolerância a erros ortográficos é limitada (o `pg_trgm` ajuda).
- Pesquisa multi-idioma: uma coluna `tsvector` por configuração de idioma, quando houver traduções.

## Plataformas afetadas

Todas (a pesquisa vive na API). Pesquisa offline de guardados: índice local simples no cliente (ex.: MiniSearch).

## Estratégia de migração

Adapter Meilisearch + indexação por eventos (fila pgmq) + reindexação inicial; os clientes não mudam.

## Impacto

- **Manutenção:** nenhum serviço extra nesta fase.
- **Segurança:** a pesquisa respeita a visibilidade e as permissões através da API.
- **Performance:** índices GIN; suficiente até dezenas de milhares de documentos.
