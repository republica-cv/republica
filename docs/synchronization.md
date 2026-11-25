# Sincronização entre dispositivos e offline

Decisão: [ADR-007](architecture-decisions/ADR-007-sincronizacao-offline.md). Implementação em `packages/offline`.

## Estado

- **1.11a (API):** preferências por campo, itens guardados (guardar/retirar idempotentes, com marca de retirado) e `GET /sync/changes` ([api.md](api.md#sincronização-entrega-111a-adr-007)). Cliente em `@republica/api-client` (`me.updatePreferences`, `me.saved`, `sync.changes`).
- **1.11b (apps):**
  - `@republica/offline` (`createSavedSync`): cópia local, fila de ações (junta ações seguidas sobre o mesmo item; sem rede ou com erro do servidor, repete com espera exponencial com variação até 1 h; uma recusa 4xx desfaz no ecrã) e pull incremental que não desfaz ações ainda na fila. Sem dependências de plataforma.
  - **Mobile:** cópia em SQLite (`expo-sqlite/kv-store`); sincroniza ao entrar, ao voltar ao primeiro plano e quando a rede regressa; botão "Guardar" no detalhe da proposta e lista "Guardados" no Perfil, com o estado da sincronização sempre visível. **Sair apaga tudo do dispositivo** (também ao arrancar sem sessão).
  - **Web:** sempre ligada, sem fila: botão "Guardar" (as páginas são estáticas; o estado vem de uma server action com a sessão do pedido) e "Guardados" no Perfil.
  - **Desktop:** fica para uma entrega seguinte (mesmo `@republica/offline`, com armazenamento próprio).
- **2.6c (respostas a sondagens):** `@republica/offline` (`createPollAnswers`): sem rede, a resposta fica no dispositivo e é enviada por ordem quando a rede volta (mesma espera crescente). Se a sondagem fechou entretanto (`409 closed`), já foi respondida noutro dispositivo ou é só para membros, a resposta não conta e a pessoa vê o motivo. As opções escolhidas só ficam no dispositivo até ao envio; depois fica apenas o resultado. **Mobile:** em SQLite, envia ao entrar, ao voltar ao primeiro plano e quando a rede regressa, com "N respostas por enviar" sempre visível. **Desktop:** ainda sem fila; sem rede, diz que a resposta não foi enviada. **Web:** sempre ligada.
- **2.7c (respostas a consultas):** a mesma fila, agora genérica (`createAnswerQueue`; `createPollAnswers` e `createConsultationAnswers` só mudam o que se envia e a chave no dispositivo). A fila das sondagens da 2.6c é migrada sem perder respostas por enviar. **Mobile:** o questionário é validado no telemóvel (perguntas obrigatórias) antes de entrar na fila; "N consultas por enviar" sempre visível; fora do território (`out_of_scope`) é uma recusa com aviso. **Desktop:** sem fila, como nas sondagens.

## Modelo

- **O servidor é a autoridade.** Os clientes guardam cópias locais e uma fila de operações pendentes.
- **Armazenamento local:**

| Plataforma | Armazenamento                                                         |
| ---------- | --------------------------------------------------------------------- |
| Web / PWA  | IndexedDB (via Dexie) + Cache Storage do service worker               |
| Mobile     | SQLite (`expo-sqlite`); tokens em `expo-secure-store`                 |
| Desktop    | SQLite (plugin SQL do Tauri); tokens no keychain do sistema operativo |

## O que sincroniza

| Dado                                        | Estratégia de conflito                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Preferências (idioma, tema, acessibilidade) | Por campo, vence a alteração mais recente (timestamp do servidor)                          |
| Itens guardados, seguir                     | Conjunto: adicionar e remover são operações independentes e idempotentes                   |
| Progresso de leitura                        | Vence o maior progresso                                                                    |
| Comentários, apoios, inscrições em eventos  | Só acrescentam; o servidor rejeita duplicados por chave de idempotência ou restrição única |
| Rascunhos (propostas, posts)                | Versão otimista (`If-Match`). Em conflito, o utilizador escolhe entre as duas versões      |
| Estado de onboarding                        | Vence o passo mais avançado                                                                |
| Conversas IA                                | Só acrescentam (fase 4), se o utilizador ativar a sincronização                            |
| Respostas a sondagens e consultas           | Só acrescentam; rejeitadas se a sondagem ou consulta já fechou (o utilizador é avisado)    |

**Exceção:** votos vinculativos (nível 4) **nunca** entram na fila offline. Exigem ligação e confirmação imediata do servidor de voto ([voting.md](voting.md)).

## Fluxo de escrita

```text
ação do utilizador
 → validação local (Zod)
 → atualização otimista da UI
 → operação na fila local { id, idempotencyKey, tipo, payload, tentativas, criadoEm }
 → envio quando online, por ordem
     ✓ 2xx  → remover da fila, aplicar a resposta do servidor
     ✗ 409  → conflito → resolver segundo a tabela acima
     ✗ 4xx  → falha definitiva → reverter e avisar o utilizador
     ✗ 5xx / rede → retry com backoff exponencial + jitter (máx. ~1 h entre tentativas)
```

## Fluxo de leitura (pull incremental)

`GET /api/v1/sync/changes?since=<cursor>` devolve as alterações feitas desde o cursor nas coleções que o utilizador sincroniza, mais o novo cursor. Chamado:

- no arranque e ao voltar online;
- quando a app regressa ao primeiro plano;
- quando chega um sinal do Realtime ou de uma notificação push.

## Estado visível ao utilizador

O componente `SyncStatus` mostra sempre um de quatro estados: **Sincronizado** · **A sincronizar (n)** · **Offline, n ações pendentes** · **Erro, tocar para ver**.

Regra da especificação: nunca esconder que se está offline.

## Privacidade

- O utilizador pode desligar a sincronização por categoria em Perfil → Sincronização.
- **Logout ou revogação remota:** apagar a base local, a fila, a cache e os tokens desse dispositivo.
- "Gerir dados offline" mostra o espaço ocupado e permite apagar tudo.

## Testes obrigatórios

Fila com idempotência · retry com backoff · cada estratégia de conflito · logout limpa dados · cenário E2E "ação offline no mobile → aparece na web".
