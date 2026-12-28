# Sistema de voto e participação

Decisões: [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md) (níveis de voto e motor Belenios) e [ADR-013](architecture-decisions/ADR-013-verificacao-identidade-kyc.md) (verificação de identidade).

## Os quatro níveis

| Nível                      | O que é                                                              | Quem participa                                         | Sigilo                                                                              | Fase   |
| -------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------ |
| **1. Apoio**               | Apoiar (👍) debates, comentários e propostas                         | Utilizador registado                                   | Só a contagem é pública                                                             | 2      |
| **2. Sondagem**            | Pergunta rápida, indicativa                                          | Utilizador registado (ou só membros)                   | Resposta separada da participação                                                   | 2      |
| **3. Consulta**            | Opinião estruturada sobre uma proposta (escolha, escala, comentário) | Configurável: todos, membros, ou um âmbito territorial | Resposta separada da participação; comentários podem ser públicos com consentimento | 2      |
| **4. Votação vinculativa** | Eleições internas; aprovar programa, estatutos ou propostas          | **Só membros elegíveis com identidade verificada**     | **Criptográfico (Belenios)**                                                        | **2B** |

Regra para toda a interface: **um nível nunca se apresenta como outro.** Sondagens e consultas mostram sempre "Resultado indicativo, não vinculativo". Só o nível 4 usa as palavras "eleição" e "votação vinculativa".

## Níveis 1 a 3 (sistema principal)

### Apoio

- Um apoio por pessoa e por alvo; pode ser retirado.
- Mostra a contagem. A lista de quem apoiou só aparece se cada pessoa o permitir no perfil (por defeito, privada).
- Não dá reputação nem poder; serve só para ordenar por relevância, de forma transparente.

### Sondagens e consultas

- **Separação participação/resposta:** guarda-se "a pessoa X participou" numa tabela e "a resposta foi Y" noutra, **sem ligação** entre elas e com hora arredondada (ex.: à hora). Impede que a interface ou os relatórios liguem respostas a pessoas.
- **Limite honesto:** quem tem acesso total à base de dados poderia, em teoria, tentar correlacionar. Por isso os níveis 2 e 3 são sempre **indicativos**. Para decisões, usa-se o nível 4.
- **Resultados:** por defeito só depois de fechar, para evitar efeito de manada. O autor pode escolher "visíveis após responder".
- Âmbito territorial opcional (nacional, ilha, concelho, diáspora).
- Funcionam offline: a resposta entra na fila (ADR-007) e é rejeitada pelo servidor se a consulta já tiver fechado, com aviso claro.

## Nível 4 — Votação vinculativa

### Princípios

| #   | Princípio                | Como se garante                                                                                                                                                                                                                                                    |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Elegibilidade**        | Caderno eleitoral **de cada organização** (ADR-019), gerado por regras (membro há ≥ X dias, âmbito territorial) e **congelado** antes da abertura. **Nunca pelas quotas:** o art. 17.º da Lei n.º 102/V/99 proíbe condicionar o voto ao pagamento de contribuições |
| 2   | **Uma pessoa, um voto**  | Só membros com identidade verificada (ADR-013) **e segundo fator ativo** (MFA, ver reforço 2); uma credencial por eleitor                                                                                                                                          |
| 3   | **Sigilo**               | Votos cifrados no dispositivo do eleitor (Belenios). A chave de decifragem é repartida pelos guardiões da comissão eleitoral; ninguém sozinho a tem, nem os administradores                                                                                        |
| 4   | **Verificabilidade**     | O eleitor recebe um código para confirmar que o seu boletim está na urna pública; qualquer pessoa pode verificar o apuramento                                                                                                                                      |
| 5   | **Resistência a coação** | Pode votar de novo; conta o último boletim. O recibo não revela o sentido do voto                                                                                                                                                                                  |
| 6   | **Auditoria**            | Todas as ações da comissão e dos admins no `audit_logs`; configuração bloqueada após abertura                                                                                                                                                                      |
| 7   | **Sempre online**        | **Exceção ao ADR-007:** votos vinculativos nunca entram na fila offline; sem rede, a interface explica que é preciso ligação                                                                                                                                       |
| 8   | **Neutralidade**         | Sem resultados parciais; ordem dos candidatos aleatória por eleitor; lembretes neutros, iguais para todos                                                                                                                                                          |
| 9   | **Acessibilidade**       | Boletim utilizável com teclado e leitor de ecrã; tempo sem limite artificial; linguagem simples                                                                                                                                                                    |
| 10  | **Separação de funções** | Nem `SUPER_ADMIN` nem `ADMIN` podem alterar um caderno congelado, ver votos ou apurar sozinhos                                                                                                                                                                     |
| 11  | **Isolamento**           | Urna num alojamento próprio, sem acesso à base de dados principal; os administradores da app não têm acesso a esse alojamento (reforço 1)                                                                                                                          |
| 12  | **Origem exclusiva**     | A cabine só existe em `vote.republica.cv`, sem conteúdo de terceiros, com CSP restritiva e cookies isolados; nas apps, abre no navegador do sistema, nunca numa WebView (reforço 3)                                                                                |

### Reforços de segurança (2026-11-16)

Decididos no [ADR-012](architecture-decisions/ADR-012-niveis-de-voto-belenios.md#reforços-2026-11-16):

1. **Contentor de voto isolado.** O Belenios corre num projeto de alojamento próprio, com armazenamento, segredos e cópias de segurança próprios. Fala com a app principal só por chamadas assinadas e auditadas: o caderno congelado vai para lá; os resultados e as provas vêm de lá.
2. **MFA obrigatório para votar.** A cabine exige o segundo fator (TOTP ou passkey), que tem de estar ativo antes de o caderno congelar. Recuperar ou trocar o segundo fator exige nova verificação de identidade. Durante uma eleição aberta, mudar o email, a password ou o segundo fator obriga a voltar a verificar a identidade antes de votar.
3. **Subdomínio exclusivo.** `vote.republica.cv` serve só a cabine e as páginas públicas de verificação, sem conteúdo de terceiros.

### Arquitetura

```text
REPÚBLICA (apps/api + apps/civic)                 BELENIOS (serviço separado)
───────────────────────────────────               ────────────────────────────
membros + identidade verificada                    eleição (perguntas, boletim)
 → regras de elegibilidade                         urna pública (boletins cifrados)
 → caderno eleitoral congelado ──── lista ───────► credenciais por eleitor
 → convite / login do eleitor ───── SSO ─────────► cabine de voto (cifra no cliente)
 → estado "votou / não votou"*                     apuramento com chaves dos guardiões
 ◄── resultado + prova + link de verificação ───── resultados verificáveis
```

\* Só a participação, nunca o sentido do voto. Se a lei ou os estatutos o pedirem, nem a participação individual é exposta.

- O Belenios corre como **serviço separado** (Docker), num **alojamento isolado** (projeto Railway próprio ou VPS dedicado), com domínio próprio `vote.republica.cv`.
- A **cabine** (a página que cifra o voto) é servida só por `vote.republica.cv`, com o nosso design. O `apps/civic` mostra as eleições e a elegibilidade e abre a cabine: na web, numa página do subdomínio; no mobile e no desktop, no navegador do sistema. Se a cabine própria se mostrar inviável, usa-se a do Belenios com o nosso tema, no mesmo subdomínio.
- Os detalhes de integração (credenciais, SSO, revotação, tipos de boletim) **são validados num spike técnico** no início da Fase 2B, antes de qualquer compromisso.

### Ciclo de vida de uma eleição

```text
Rascunho → Configurada → Caderno congelado → Aberta → Encerrada → Apuramento → Resultados publicados → Arquivada
                     ↘ Cancelada (com justificação pública, antes de Aberta)
```

- Depois de **Aberta**: perguntas, opções e caderno não mudam.
- **Apuramento:** exige o quórum de guardiões definido (ex.: 3 de 5).
- **Resultados:** publicados com a prova do Belenios e o número de votantes face aos eleitores inscritos.

### Papéis novos (RBAC)

| Papel                 | Pode                                                                               | Não pode                             |
| --------------------- | ---------------------------------------------------------------------------------- | ------------------------------------ |
| `ELECTION_COMMISSION` | Criar e configurar eleições, congelar caderno, abrir e fechar, publicar resultados | Ver votos; alterar caderno congelado |
| `ELECTION_TRUSTEE`    | Gerar e guardar a sua parte da chave; participar no apuramento                     | Configurar eleições                  |
| `IDENTITY_REVIEWER`   | Rever verificações de identidade falhadas ou contestadas                           | Ver documentos depois de decididos   |

Os papéis são atribuídos com MFA obrigatório e a atribuição fica auditada. Uma pessoa não acumula `ELECTION_COMMISSION` e `ELECTION_TRUSTEE` na mesma eleição.

### Tipos de boletim (a confirmar no spike)

Escolha única (sim/não/abstenção), escolha múltipla com limite, lista de candidatos. Voto preferencial (ordenação) só se o Belenios o suportar no modo necessário.

## Modelo de dados (resumo)

Ver [database.md](database.md#votação).

## Plano de execução

**Fase 2 (níveis 1 a 3):**

1. Apoios (tabela `endorsements`), API e componentes nas três plataformas.
2. Sondagens: criação no admin e na Ágora, resposta, resultados, fecho automático.
3. Consultas: questionário configurável, âmbito, ligação às propostas (estado "Em consulta"), relatório exportável.
4. Testes: unicidade, separação participação/resposta, fecho, offline.

**Fase 2B (nível 4):**

| #     | Entrega                                                                                                                                                | Critério de pronto                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| 2B.1  | **Validação jurídica**: estatutos e lei dos partidos de Cabo Verde vs. voto eletrónico                                                                 | Parecer escrito de jurista                                                              |
| 2B.2  | **Spike Belenios**: instalar em alojamento isolado, criar eleição de teste, integrar caderno e login; escolher a assinatura das chamadas (HMAC, mTLS…) | Relatório + ADR atualizado                                                              |
| 2B.3  | Verificação de identidade (ADR-013) + MFA obrigatório para membros elegíveis; recuperação do 2.º fator com nova verificação                            | Membro verificado de ponta a ponta; sequestro de conta pelo suporte testado e bloqueado |
| 2B.4  | Modelo de eleições, elegibilidade e caderno eleitoral                                                                                                  | Congelamento testado; alterações bloqueadas                                             |
| 2B.5  | Papéis da comissão e dos guardiões, cerimónia de chaves                                                                                                | Apuramento com quórum testado                                                           |
| 2B.6  | Cabine de voto em `vote.republica.cv`, aberta pelo `apps/civic` (web; mobile e desktop no navegador do sistema)                                        | Teclado + leitor de ecrã OK; CSP sem violações; nunca numa WebView                      |
| 2B.7  | Publicação de resultados verificáveis                                                                                                                  | Verificação independente com as ferramentas do Belenios                                 |
| 2B.8  | **Testes de carga** (pico de votação) e **pentest externo**, incluindo o isolamento entre a app e a urna                                               | Relatório sem falhas críticas                                                           |
| 2B.9  | **Eleição piloto não vinculativa** com membros reais                                                                                                   | Relatório público do piloto                                                             |
| 2B.10 | Primeira votação vinculativa                                                                                                                           | Aprovada pela comissão eleitoral                                                        |

## Riscos

| Risco                                               | Mitigação                                                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Coação em voto remoto (alguém a ver a pessoa votar) | Revotação; o recibo não prova o sentido; explicar ao eleitor                                      |
| Dispositivo do eleitor comprometido                 | Verificação do boletim; voto presencial assistido como alternativa                                |
| Exclusão de quem não tem smartphone ou documento    | Canal alternativo de verificação presencial (ADR-013)                                             |
| Ataques de negação de serviço no período de votação | Janela de votação de vários dias; rate limiting; CDN; possibilidade de prolongar com justificação |
| Contestação de resultados                           | Prova pública verificável; auditoria; procedimento de reclamação definido nos estatutos           |
