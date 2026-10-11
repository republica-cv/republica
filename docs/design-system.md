# Design System

Decisão: [ADR-008](architecture-decisions/ADR-008-design-tokens.md). Implementação em `packages/design-system`.

## Direção visual

**Liberdade + Inteligência + Futuro + Humanidade + República.** Premium, editorial, arquitetónico, calmo. Sem excesso de vermelho, bandeiras, neon ou estética cyberpunk.

O logótipo e a identidade oficial ainda não foram entregues. Até lá usa-se o logotipo tipográfico "REPÚBLICA".

## Tokens

Fonte única: ficheiros JSON em `packages/design-system/tokens/`. Um build gera três saídas:

| Saída | Consumidores |
|---|---|
| CSS custom properties (`--color-bg-primary`, …) | web, admin, desktop |
| Preset Tailwind | web, admin, desktop |
| Objeto TypeScript (tema) | mobile (React Native) |

### Cor

Paleta base:

| Nome | Uso |
|---|---|
| Deep Navy | fundo principal (escuro) |
| Midnight | superfícies (escuro) |
| Graphite | texto secundário, bordas |
| White | fundo principal (claro), texto (escuro) |
| Silver | superfícies (claro), divisores |
| Metallic Gold | acento principal, CTAs |
| Electric Blue | acento secundário, links, foco |
| Cyan discreto | dados, gráficos |
| Green orgânico | sucesso, sustentabilidade |

Tokens semânticos (os componentes usam **só** estes, nunca a paleta diretamente):

```text
--color-bg-primary   --color-bg-secondary   --color-surface
--color-text-primary --color-text-secondary
--color-accent       --color-accent-secondary
--color-border
--color-success      --color-warning        --color-danger
```

Os valores hexadecimais finais são definidos e validados na entrega 1.2. Cada par texto/fundo tem de cumprir o contraste WCAG AA: **4.5:1 para texto normal** e **3:1 para texto grande e elementos de UI**. Há temas claro e escuro, mais a opção "sistema".

### Tipografia

| Token | Fonte | Uso |
|---|---|---|
| `--font-heading` | Space Grotesk | títulos, hero |
| `--font-body` | Inter | texto, UI |
| `--font-editorial` | Cormorant Garamond | citações, manifesto |

As fontes são servidas localmente (self-hosted): `next/font` na web e `expo-font` no mobile. Escala tipográfica fluida com `clamp()` na web; no mobile respeita o tamanho de fonte do sistema.

### Espaço, raio, sombra, movimento

```text
--space-1 4px  --space-2 8px  --space-3 12px --space-4 16px
--space-6 24px --space-8 32px --space-12 48px --space-16 64px

--radius-sm 6px  --radius-md 10px  --radius-lg 16px  --radius-xl 24px

--shadow-sm / --shadow-md / --shadow-lg   (subtis; no escuro, usar realce de borda)

--motion-fast 120ms   --motion-normal 200ms   --motion-slow 400ms
easing padrão: cubic-bezier(0.2, 0, 0, 1)
```

Com `prefers-reduced-motion` (ou a definição equivalente do sistema), as animações passam a fade simples ou desaparecem.

### Breakpoints

`mobile < 640` · `tablet 640–1023` · `desktop 1024–1439` · `large 1440–1919` · `ultrawide ≥ 1920`

## Componentes

Lista completa na secção 51 da [especificação](specification.md#51-componentes-ui).

| Package | Base | Plataformas |
|---|---|---|
| `packages/ui` | shadcn/ui + Radix (acessibilidade) | web, admin, desktop |
| `packages/mobile-ui` | React Native | mobile |
| `packages/desktop-ui` | `ui` | desktop: Sidebar, CommandPalette, atalhos |

Cada componente tem:

- **Estados:** default, hover, focus-visible, pressed, disabled, loading, erro.
- **Acessibilidade:** papel ARIA, navegação por teclado, área de toque ≥ 44×44.
- **Textos:** só chaves i18n, nunca texto fixo.
- **Documentação:** página de catálogo de componentes (ferramenta a definir na Fase 1).

Os componentes de estado (`EmptyState`, `LoadingState`, `ErrorState`, `OfflineState`, `SyncStatus`) são obrigatórios em todos os ecrãs de dados.
