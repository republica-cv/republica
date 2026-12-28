# Acessibilidade

**Meta: WCAG 2.2 nível AA** em todas as plataformas. A página pública `/acessibilidade` publica a declaração de conformidade e um contacto para reportar barreiras.

## Requisitos por área

| Área         | Requisito                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Teclado      | Tudo operável por teclado; ordem de foco lógica; link "Saltar para o conteúdo"; sem armadilhas de foco (exceto modais, que devolvem o foco ao fechar) |
| Foco         | Indicador visível (`focus-visible`) com contraste ≥ 3:1; nunca `outline: none` sem substituto                                                         |
| Contraste    | Texto ≥ 4.5:1; texto grande e UI ≥ 3:1, validado nos tokens em ambos os temas                                                                         |
| Semântica    | HTML semântico; landmarks; um `h1` por página; hierarquia de títulos correta                                                                          |
| ARIA         | Só quando o HTML não chega; componentes Radix já trazem padrões corretos                                                                              |
| Imagens      | `alt` obrigatório (o CMS bloqueia a publicação sem ele); imagens decorativas com `alt=""`                                                             |
| Multimédia   | Legendas em vídeos; transcrições em podcasts e discursos                                                                                              |
| Movimento    | Respeitar `prefers-reduced-motion`; nada pisca mais de 3 vezes por segundo; parallax desativável                                                      |
| Texto        | Zoom até 200% sem perda; tamanho de fonte ajustável no Perfil; respeitar o tamanho do sistema no mobile                                               |
| Toque        | Áreas mínimas de 44×44 (WCAG 2.2 pede pelo menos 24×24; adotamos 44)                                                                                  |
| Cor          | Nunca a única forma de transmitir informação (estados de proposta com ícone + texto)                                                                  |
| Formulários  | Labels visíveis; erros com texto, ligados por `aria-describedby`; sem limite de tempo                                                                 |
| Gráficos     | Cada gráfico tem tabela de dados alternativa e resumo textual                                                                                         |
| Autenticação | Sem testes cognitivos; permitir colar passwords e usar gestores de passwords (WCAG 2.2, 3.3.8)                                                        |

## Plataformas

- **Web e desktop:** NVDA (Windows), VoiceOver (macOS), Orca (Linux).
- **Mobile:** VoiceOver (iOS) e TalkBack (Android); Dynamic Type; orientação vertical e horizontal nos ecrãs de leitura.

## Verificação

| Tipo                                                                                          | Quando                                   |
| --------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Automático: `eslint-plugin-jsx-a11y`, axe-core nos testes de componentes e nos E2E Playwright | Cada PR                                  |
| Manual: teclado + um leitor de ecrã por plataforma tocada                                     | Cada funcionalidade (Definition of Done) |
| Auditoria completa                                                                            | Antes de cada lançamento público         |

Os resultados automáticos não bastam: cerca de metade dos problemas só se encontra com testes manuais.

### Documentos PDF

Os relatórios em PDF da Transparência e do Observatório ([ADR-018](architecture-decisions/ADR-018-relatorios-pdf.md)) são etiquetados (PDF/UA). Têm o idioma do documento, títulos, tabelas com cabeçalho e gráficos com texto alternativo, e os mesmos valores aparecem sempre numa tabela. Os testes confirmam a estrutura, mas não a validam. **Antes do lançamento público**, passam-se os dois relatórios no PAC ou no veraPDF e lê-se um deles com um leitor de ecrã (NVDA ou VoiceOver).
