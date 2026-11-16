# ADR-012 — Quatro níveis de voto; Belenios para votação vinculativa

- **Estado:** Aceite (2026-10-11), com reforços aceites em 2026-11-16. Integração sujeita ao spike 2B.2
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

## Reforços (2026-11-16)

Pedidos pelo fundador para garantir voto de pessoas verificadas, perfil seguro, privacidade e proteção contra fraude.

### 1. Contentor de voto isolado

- O Belenios corre num **alojamento próprio**: projeto separado no Railway ou VPS dedicado, nunca no mesmo projeto da API.
- **Sem acesso à base de dados principal** nem às chaves do Supabase. Tem armazenamento, segredos e cópias de segurança próprios.
- A ligação à app principal faz-se só em dois sentidos, por chamadas autenticadas e assinadas, todas auditadas:
  - envio do caderno eleitoral congelado;
  - leitura de resultados e provas.
- O login do eleitor passa por um token de curta duração (SSO). O mecanismo concreto (HMAC, mTLS ou outro) é escolhido no spike 2B.2.
- O acesso ao alojamento usa contas próprias com MFA. Os administradores da app (`SUPER_ADMIN`, `ADMIN`) **não têm acesso ao alojamento de voto**.

Resultado: comprometer a app principal não dá acesso à urna nem permite alterá-la.

### 2. Autenticação forte para votar (MFA obrigatório)

- A cabine exige sessão com **segundo fator** (`aal2`: TOTP ou passkey), além da identidade verificada (ADR-013).
- **Prazo:** o membro elegível tem de ter o MFA ativo antes de o caderno congelar, e é avisado com antecedência. Quem não o consegue usar vota pelo canal presencial assistido.
- **Recuperar ou trocar o segundo fator** exige nova verificação de identidade. Impede o sequestro da conta através do suporte.
- **Durante uma eleição aberta**, mudar o email, a password ou o segundo fator obriga a voltar a verificar a identidade antes de votar. A mudança fica auditada.

A identidade verificada prova que a pessoa existe e é única; o segundo fator prova que é ela quem está a votar.

### 3. Subdomínio exclusivo `vote.republica.cv`

- O subdomínio serve **só** a cabine de voto e as páginas públicas de verificação (urna e apuramento).
- **Nada de terceiros:** sem scripts externos, analytics ou fontes remotas.
- **CSP restritiva:** `default-src 'self'`, scripts só com nonce, `frame-ancestors 'none'`, mais HSTS com preload.
- **Cookies isolados:** cookies `__Host-` presos ao subdomínio. A app principal nunca usa cookies com `Domain=.republica.cv`, para que nada seja partilhado entre os dois.
- **A cabine (a página que cifra o voto) só existe em `vote.republica.cv`**, com o nosso design. O `apps/civic` mostra as eleições e a elegibilidade e abre a cabine:
  - **na web**, numa página desse subdomínio;
  - **no mobile e no desktop**, no navegador do sistema (Custom Tabs, `SFSafariViewController`/`ASWebAuthenticationSession` ou o navegador externo). **Nunca numa WebView** da app, que a app poderia inspecionar ou alterar.
- As páginas de verificação são públicas e não pedem login.

## Consequências

- Mais um serviço a alojar (`vote.republica.cv`), num alojamento próprio e com custos próprios.
- Todos os membros elegíveis precisam de MFA ativo antes de cada eleição (com canal presencial para quem não o consegue usar).
- Os votos vinculativos não ficam na nossa base de dados; só o caderno, a participação e os resultados.
- São precisos papéis novos (`ELECTION_COMMISSION`, `ELECTION_TRUSTEE`, `IDENTITY_REVIEWER`) e uma cerimónia de chaves.
- Os votos vinculativos **não usam a fila offline** (exceção ao ADR-007).
- Antes de qualquer votação vinculativa: parecer jurídico, pentest externo e eleição piloto.

## Plataformas afetadas

Todas: o `apps/civic` (web, mobile, desktop) abre a cabine, que é servida só por `vote.republica.cv`. Novo serviço Belenios, em alojamento isolado.

## Estratégia de migração

O Belenios é self-hostable e corre igual no Railway ou no VPS (coerente com o ADR-002). Se o spike mostrar que é inadequado, avalia-se outro sistema verificável (ex.: Helios, ElectionGuard) atrás da mesma integração de caderno e resultados.

## Impacto

- **Manutenção:** serviço em OCaml que não dominamos; mitigado por usar versões estáveis e não modificar o núcleo.
- **Segurança:** sigilo e verificabilidade criptográficos; separação de funções; pentest obrigatório.
- **Performance:** pico de carga concentrado; janela de votação de vários dias e testes de carga.
