# ADR-007 — Sincronização: servidor autoritativo + fila offline idempotente

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

Sessão, preferências, guardados, progresso, rascunhos e participação têm de continuar entre dispositivos, e algumas ações têm de funcionar offline.

## Opções consideradas

1. **Motor de sync de terceiros (PowerSync, ElectricSQL):** potente, mas é mais um serviço, aumenta a dependência e liga-se diretamente à BD (contraria o ADR-002, regra 2).
2. **CRDTs (Yjs/Automerge):** complexidade desnecessária; não há edição colaborativa em tempo real.
3. **Motor próprio simples:** servidor autoritativo, fila de operações idempotentes, pull incremental por cursor, resolução de conflitos por tipo de dado.

## Decisão

Opção 3, em `packages/offline`, com adapters de armazenamento por plataforma (IndexedDB, expo-sqlite, Tauri SQL). Detalhes em [synchronization.md](../synchronization.md).

## Consequências

- Âmbito controlado: só as coleções da tabela de sincronização, não a base de dados inteira.
- Precisa de testes rigorosos de fila, retry e conflitos.
- Se um dia houver edição colaborativa (ex.: assembleias), avaliar CRDT só para esse caso.

## Plataformas afetadas

Web/PWA, mobile, desktop.

## Estratégia de migração

As operações têm formato versionado (`schemaVersion`), por isso clientes antigos continuam compatíveis enquanto a API aceitar a versão.

## Impacto

- **Manutenção:** código nosso, mas pequeno e testável.
- **Segurança:** cada operação passa pela autorização normal da API; os dados locais são apagados no logout e na revogação.
- **Performance:** pull incremental; envio em lote; sem polling agressivo (dispara ao abrir, ao voltar online e com Realtime).
