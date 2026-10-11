# ADR-011 — Identidade visual oficial e navegação por sidebar na web

- **Estado:** Aceite (2026-10-11)
- **Data:** 2026-10-11

## Problema

O fundador entregou a maqueta oficial (República_UI), o logótipo e uma folha de Design System v1.0. Estas referências divergem da especificação em três pontos:

1. **Paleta:** a especificação pede Deep Navy, Gold e Electric Blue; o logótipo traz uma paleta "elemental" (Terra, Água, Ar, Fogo, Dourado).
2. **Navegação:** a especificação (secção 8) pede navbar no topo na web; a maqueta usa sidebar.
3. **Referências entre si:** a maqueta usa botão dourado e tema claro; a folha usa botão azul e tema escuro.

## Opções consideradas

- **Paleta:** só a da especificação / só a elemental / **combinar**: elemental como marca, navy como base escura.
- **Navegação:** navbar no topo / **sidebar a partir de 1024 px**.
- **CTA:** dourado / azul.
- **Tema:** claro / escuro / **sistema**.
- **Títulos:** só sans / **serif editorial no hero + sans nos restantes**.

## Decisão (escolhas do fundador, 2026-10-11)

| Tema          | Decisão                                                                               |
| ------------- | ------------------------------------------------------------------------------------- |
| Paleta        | Elemental oficial + navy da maqueta como base escura                                  |
| CTA principal | **Dourado** `#F3B43F` com texto grafite; Água/Ar para links e ações secundárias       |
| Tema          | **Segue o sistema**; claro e escuro com o mesmo cuidado                               |
| Navegação web | **Sidebar navy** em ≥ 1024 px; abaixo disso, barra superior + barra inferior + drawer |
| Tipografia    | Cormorant Garamond (editorial), Sora (títulos), Inter (texto)                         |

Detalhes em [design-system.md](../design-system.md).

## Consequências

- A secção 8 da especificação fica substituída para a web; a arquitetura de informação mantém-se.
- Web e desktop ficam visualmente quase iguais, o que reforça a continuidade entre dispositivos.
- Ar e Dourado não podem ser cor de texto sobre fundo claro (contraste < 2). Fica registado como regra nos tokens e é testado automaticamente.
- É preciso um SVG do logótipo e uma versão simplificada para ícones.

## Plataformas afetadas

Web, PWA, desktop, admin (sidebar); mobile (cores, tipografia).

## Estratégia de migração

Tudo vive em tokens (ADR-008). Mudar a cor do CTA ou o tema por defeito é uma alteração de configuração.

## Impacto

- **Manutenção:** um só layout para web larga e desktop (componentes de `desktop-ui` reutilizados).
- **Segurança:** nenhum.
- **Performance:** fontes serif só carregadas onde usadas (subset latino, `display: swap`); imagens do hero otimizadas (AVIF/WebP, `priority` só no hero).
