# ADR-013 — Verificação de identidade por documento + selfie (KYC)

- **Estado:** Aceite (2026-10-11). Fornecedor por escolher
- **Data:** 2026-10-11

## Problema

O voto vinculativo exige "uma pessoa, um voto". Uma conta de email ou um número de telefone não garantem que cada membro é uma pessoa real e única.

## Opções consideradas

1. **Verificação pela estrutura** (coordenador valida o documento presencialmente): barata, mas lenta e dependente de pessoas.
2. **Documento + selfie online** com um serviço especializado (KYC): automática e escalável, mas trata dados sensíveis, incluindo biométricos.
3. **Telefone verificado por SMS:** fraco, porque uma pessoa pode ter vários números.

## Decisão

Opção 2 (escolha do fundador), com estas regras de proteção:

| Regra                                    | Detalhe                                                                                                                                                                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Só para quem vai votar                   | A verificação é pedida a membros, para o voto vinculativo. Não é exigida para usar a plataforma                                                                                                                                                                                |
| Consentimento explícito                  | Ecrã próprio explica o que é recolhido, por quem, para quê e por quanto tempo; consentimento separado e revogável                                                                                                                                                              |
| **Não guardamos documentos nem selfies** | Na nossa BD fica só: estado, fornecedor, referência, data, validade, nível, e um _hash_ do número do documento para detetar duplicados                                                                                                                                         |
| Retenção no fornecedor                   | Contrato (DPA) com retenção mínima e eliminação após a decisão; dados tratados na UE ou em país com proteção adequada                                                                                                                                                          |
| Sem treino nem reutilização              | O fornecedor não pode usar os dados para outros fins                                                                                                                                                                                                                           |
| **Canal alternativo**                    | Quem não tem smartphone, documento aceite pelo fornecedor ou não quer biometria pode ser verificado presencialmente por um `IDENTITY_REVIEWER`. Ninguém fica excluído do voto por isso                                                                                         |
| Revisão humana                           | Falhas e contestações vão para um `IDENTITY_REVIEWER`; nenhuma recusa definitiva é só automática                                                                                                                                                                               |
| Validade                                 | A verificação expira (ex.: 2 anos) ou com a validade do documento                                                                                                                                                                                                              |
| **Conta protegida (2026-11-16)**         | A identidade verificada só serve para votar com o segundo fator ativo (MFA). Recuperar ou trocar o segundo fator, ou mudar email ou password durante uma eleição aberta, exige nova verificação ([ADR-012, reforço 2](ADR-012-niveis-de-voto-belenios.md#reforços-2026-11-16)) |

### Critérios para escolher o fornecedor (antes da 2B.3)

- **Aceita documentos cabo-verdianos:** CNI (Cartão Nacional de Identificação), passaporte e títulos de residência da diáspora. **A confirmar com cada fornecedor.**
- Deteção de vida (liveness) e de documentos falsos.
- SDK para web, React Native e WebView (Tauri).
- DPA compatível com o RGPD e com a lei de Cabo Verde; tratamento na UE.
- Custo por verificação, a orçamentar.
- Opção de não reter imagens.

## Consequências

- Custo por membro verificado.
- Dados biométricos são categoria especial (RGPD art. 9.º); exige consentimento explícito e avaliação de impacto (DPIA) antes de ativar.
- Dependência de um terceiro para um passo crítico, mitigada pelo canal presencial.

## Plataformas afetadas

Web, mobile e desktop (fluxo de verificação); admin (revisão).

## Estratégia de migração

O fornecedor fica atrás de um adapter (`packages/identity`, novo). Trocar de fornecedor não invalida verificações já feitas; só as novas usam o novo.

## Impacto

- **Manutenção:** integração de SDK e webhooks.
- **Segurança:** não guardar imagens reduz drasticamente o impacto de uma fuga; webhooks assinados; o hash do documento usa um segredo (HMAC), para não ser revertível.
- **Performance:** verificação assíncrona (minutos); não bloqueia o resto da app.
