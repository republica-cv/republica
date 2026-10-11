# ADR-012 — Quatro níveis de voto; Belenios para votação vinculativa

- **Estado:** Aceite (2026-10-11). Integração sujeita ao spike 2B.2
- **Data:** 2026-10-11

## Problema

A especificação usa "votar" para coisas muito diferentes (apoiar um comentário, responder a uma sondagem, eleger órgãos internos) e prevê votação interna no futuro. Votações vinculativas exigem sigilo, verificabilidade e "uma pessoa, um voto", garantias que uma tabela `votes` normal não dá.

## Opções consideradas

1. **Um só sistema para tudo:** demasiado fraco para eleições ou demasiado pesado para um 👍.
2. **Níveis separados, voto vinculativo com sistema próprio simples:** o sigilo dependeria de confiar em quem administra a base de dados.
3. **Níveis separados, voto vinculativo com criptografia própria:** alto risco; a criptografia de voto feita à medida é a principal causa de falhas em sistemas de voto eletrónico.
4. **Níveis separados, voto vinculativo com Belenios:** sistema open source de voto verificável, desenvolvido em investigação académica francesa (Inria/CNRS/LORIA) e usado em eleições reais.

## Decisão

Opção 4.

- **Níveis 1 a 3** (apoio, sondagem, consulta) no sistema principal, na Fase 2.
- **Nível 4** (votação vinculativa) com **Belenios** como serviço separado, interface no `apps/civic`, numa fase própria (**2B**) depois da Fase 2.

Detalhes em [voting.md](../voting.md).

## Consequências

- Mais um serviço a alojar (`vote.republica.cv`).
- Os votos vinculativos não ficam na nossa base de dados; só o caderno, a participação e os resultados.
- São precisos papéis novos (`ELECTION_COMMISSION`, `ELECTION_TRUSTEE`, `IDENTITY_REVIEWER`) e uma cerimónia de chaves.
- Os votos vinculativos **não usam a fila offline** (exceção ao ADR-007).
- Antes de qualquer votação vinculativa: parecer jurídico, pentest externo e eleição piloto.

## Plataformas afetadas

Todas (cabine no `apps/civic`, acessível por web, mobile e desktop). Novo serviço Belenios.

## Estratégia de migração

O Belenios é self-hostable e corre igual no Railway ou no VPS (coerente com o ADR-002). Se o spike mostrar que é inadequado, avalia-se outro sistema verificável (ex.: Helios, ElectionGuard) atrás da mesma integração de caderno e resultados.

## Impacto

- **Manutenção:** serviço em OCaml que não dominamos; mitigado por usar versões estáveis e não modificar o núcleo.
- **Segurança:** sigilo e verificabilidade criptográficos; separação de funções; pentest obrigatório.
- **Performance:** pico de carga concentrado; janela de votação de vários dias e testes de carga.
