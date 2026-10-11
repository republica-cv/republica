# ADR-008 — Design tokens com fonte única em JSON

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

Web (CSS e Tailwind), desktop (CSS) e mobile (objetos JS do React Native) têm de usar exatamente as mesmas cores, espaços, raios, tipografia e tempos de animação.

## Opções consideradas

1. **Definir em CSS e copiar à mão para RN:** diverge com o tempo.
2. **Definir em TypeScript e gerar CSS:** funciona, mas não segue nenhum formato standard.
3. **JSON no formato W3C Design Tokens + gerador:** standard, gera CSS vars, tema Tailwind e TS.

## Decisão

Opção 3. Os **valores** (cores, fontes, espaços, sombras) são extraídos do painel de UI de referência do fundador, ajustados à paleta da especificação e validados para contraste WCAG AA.

`packages/design-system/tokens/*.json` (primitivos → semânticos → por tema). Um **gerador próprio** (`scripts/build-tokens.ts`, sem dependências, executado diretamente pelo Node) gera `generated/tokens.css`, `generated/theme.css` (tema Tailwind v4), `src/generated/tokens.ts` (para RN) e `generated/preview.html`. Os ficheiros gerados não são editados à mão; um teste falha se estiverem desatualizados.

**Nota de implementação (entrega 1.2):** o Style Dictionary foi substituído por um gerador próprio porque as saídas necessárias (temas por `data-theme` + `prefers-color-scheme`, aliases Tailwind v4 sem referências circulares, pré-visualização com tabela de contraste) exigiriam formatos personalizados de qualquer forma. O formato dos tokens continua W3C, por isso voltar ao Style Dictionary não obriga a mexer nos tokens.

## Consequências

- Mudar uma cor = editar um JSON → todas as plataformas atualizam.
- Teste automático de contraste WCAG nos pares texto/fundo de ambos os temas.
- O formato é compatível com ferramentas de design (ex.: Figma Tokens), caso a equipa de design as use.

## Plataformas afetadas

Todas.

## Estratégia de migração

O formato W3C é independente de ferramentas; o gerador pode ser trocado (ex.: por Style Dictionary) sem mexer nos tokens.

## Impacto

- **Manutenção:** fonte única.
- **Segurança:** nenhum.
- **Performance:** CSS variables sem custo em runtime; no RN são objetos estáticos.
