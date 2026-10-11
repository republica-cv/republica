# ADR-008 — Design tokens com fonte única em JSON

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

Web (CSS e Tailwind), desktop (CSS) e mobile (objetos JS do React Native) têm de usar exatamente as mesmas cores, espaços, raios, tipografia e tempos de animação.

## Opções consideradas

1. **Definir em CSS e copiar à mão para RN:** diverge com o tempo.
2. **Definir em TypeScript e gerar CSS:** funciona, mas não segue nenhum formato standard.
3. **JSON no formato W3C Design Tokens + Style Dictionary:** standard, gera CSS vars, preset Tailwind e TS.

## Decisão

Opção 3. Os **valores** (cores, fontes, espaços, sombras) são extraídos do painel de UI de referência do fundador, ajustados à paleta da especificação e validados para contraste WCAG AA.

`packages/design-system/tokens/*.json` (primitivos → semânticos → por tema). O Style Dictionary gera `tokens.css`, `tailwind-preset.ts` e `tokens.ts` (para RN). Os ficheiros gerados não são editados à mão.

## Consequências

- Mudar uma cor = editar um JSON → todas as plataformas atualizam.
- Teste automático de contraste WCAG nos pares texto/fundo de ambos os temas.
- O formato é compatível com ferramentas de design (ex.: Figma Tokens), caso a equipa de design as use.

## Plataformas afetadas

Todas.

## Estratégia de migração

O formato W3C é independente de ferramentas; o Style Dictionary pode ser trocado sem mexer nos tokens.

## Impacto

- **Manutenção:** fonte única.
- **Segurança:** nenhum.
- **Performance:** CSS variables sem custo em runtime; no RN são objetos estáticos.
