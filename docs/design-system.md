# Design System

Decisões: [ADR-008](architecture-decisions/ADR-008-design-tokens.md) (tokens) e [ADR-011](architecture-decisions/ADR-011-identidade-visual-navegacao.md) (identidade visual e navegação). Implementação em `packages/design-system`.

## Como usar (implementado na entrega 1.2)

| Onde                                  | Como                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Fonte dos tokens                      | `packages/design-system/tokens/primitives.json` e `semantic.json` (formato W3C). **Só se editam estes.**            |
| Regenerar                             | `pnpm --filter @republica/design-system build:tokens`                                                               |
| Pré-visualização                      | Abrir `packages/design-system/generated/preview.html` no navegador: paleta, tipografia, temas e tabela de contraste |
| App web, admin, desktop (Tailwind v4) | `@import 'tailwindcss';` + `@import '@republica/design-system/theme.css';`                                          |
| CSS sem Tailwind                      | `@import '@republica/design-system/tokens.css';`                                                                    |
| Mobile (React Native) e JS            | `import { tokens } from '@republica/design-system'` → `tokens.color.light.accent`, `tokens.space[4]`…               |
| Componentes React DOM                 | `import { Button, Card, StatusBadge } from '@republica/ui'`                                                         |
| Mudar tema                            | Atributo `data-theme="light" \| "dark"` no `<html>`; sem atributo, segue o sistema                                  |

### Classes Tailwind de cor

Os nomes Tailwind são aliases dos tokens semânticos. São diferentes dos nomes das variáveis CSS para evitar referências circulares.

| Classe (ex.: `bg-…`, `text-…`)                                   | Token                                      |
| ---------------------------------------------------------------- | ------------------------------------------ |
| `canvas`, `canvas-subtle`, `card`                                | `bg-primary`, `bg-secondary`, `surface`    |
| `fg`, `fg-muted`                                                 | `text-primary`, `text-secondary`           |
| `brand`, `brand-hover`, `on-brand`                               | `accent`, `accent-hover`, `text-on-accent` |
| `link`, `line`, `focus-ring`                                     | `accent-secondary`, `border`, `focus`      |
| `positive`, `caution`, `negative`                                | `success`, `warning`, `danger`             |
| `sidebar`, `sidebar-fg`, `sidebar-fg-muted`, `sidebar-active-bg` | `sidebar-*`                                |
| `cat-1` … `cat-6`                                                | `category-1` … `category-6`                |
| `chart`                                                          | `chart-series`                             |

Tipografia: `text-h1` … `text-h6`, `text-body-lg`, `text-body`, `text-body-sm`, `text-caption` (tamanho, altura de linha e peso). Fontes: `font-heading`, `font-body`, `font-editorial`. Espaçamento: a escala por defeito do Tailwind (`p-1` = 4px … `p-16` = 64px) coincide com os tokens.

### Garantias automáticas (testes)

- **Contraste WCAG AA** de todos os pares texto/fundo, links, estados, foco, sidebar e categorias, **nos dois temas**.
- Os ficheiros gerados estão sincronizados com os JSON.
- Todas as classes de tema usadas pelos componentes existem no Tailwind (apanha gralhas e tokens removidos).
- Componentes sem violações axe-core; área de toque ≥ 44px; ativação por teclado.

### Categorias (gráficos e etiquetas)

| Categoria | Claro                    | Escuro                |
| --------- | ------------------------ | --------------------- |
| 1         | Água `#1261A0`           | Ar `#68C5E8`          |
| 2         | Terra `#8B4E35`          | Terra clara `#C98B6C` |
| 3         | Verde `#2E7D4F`          | Verde claro `#5FD38D` |
| 4         | Fogo `#E6532D`           | Dourado `#F3B43F`     |
| 5         | Ar escuro `#1B7FA8`      | Fogo `#E6532D`        |
| 6         | Dourado escuro `#A87410` | Água clara `#6FA8DC`  |

O Ar e o Dourado originais não atingem 3:1 sobre branco, e a Terra e a Água não o atingem sobre navy; daí as variantes.

### Gráficos de uma série (Observatório, 3.1)

A linha e a área de um gráfico com uma só série usam `chart-series`: Água `#1261A0` no tema claro e Ar `#3D9FCC` (`ar-600`) no escuro. Ambas foram validadas: banda de luminosidade, croma e contraste ≥ 3:1 sobre a superfície. O Ar original (`#68C5E8`) fica demasiado claro para uma linha em fundo navy. O componente é o `LineChart` de `@republica/ui`:

- linha de 2px e área a 10% só quando a escala começa no zero;
- grelha em linhas finas e só o último valor rotulado;
- dica ao passar o rato ou com as setas do teclado (`role="slider"`);
- sem legenda (o título diz o que é);
- a página mostra sempre também a tabela de todos os valores.

Componentes React Native (`packages/mobile-ui`) são criados na entrega 1.9, com os mesmos tokens.

## Referências oficiais

| Ficheiro                                                                     | Conteúdo                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [brand/republica-ui.png](brand/republica-ui.png)                             | **Maqueta oficial da interface** (homepage, sidebar, componentes)              |
| [brand/republica-logo.png](brand/republica-logo.png)                         | Símbolo oficial                                                                |
| [brand/republica-logo-variantes.png](brand/republica-logo-variantes.png)     | Logótipo horizontal, vertical, monocromático e invertido                       |
| [brand/republica-design-system-v1.png](brand/republica-design-system-v1.png) | Folha "Design System v1.0": paleta, tipografia, tokens, componentes, movimento |

Os textos e números das maquetas (Portugal 2050, Lisboa, PIB €252 B, 8.4K cidadãos…) são **ilustrativos**. Não se copiam para a app: o contexto é Cabo Verde e os números têm de ser reais ou marcados `[DEMO]`.

## Direção visual

**Liberdade + Inteligência + Futuro + Humanidade + República.** Premium, editorial, luminoso, humano. Fotografia de paisagem e de pessoas, cartões com cantos suaves, painéis em vidro discretos sobre imagens.

## Símbolo

Três mãos (Terra, Água, Ar) à volta de uma tocha (Fogo, Dourado): **unidade na diversidade**.

**Vetorização fiel do PNG oficial (2026-10-11)**, em [`brand/svg/`](brand/svg/). É uma camada por cor, com os hex **oficiais** da paleta, e inclui as três mãos, os dedos, a tocha, as duas chamas e as ondas de ar. Fidelidade medida contra o original: **96,7 % da silhueta e 98,9 % dos pixels**. Por camada: Terra 98 %, Dourado 97 %, Água 96 %, Fogo 96 %, Ar 96 %.

| Ficheiro                       | Uso                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `republica-symbol.svg`         | Símbolo a cores: uso principal, em fundos claros e escuros, e favicon (legível até 32 px)          |
| `republica-symbol-mono.svg`    | Uma cor (`currentColor`). A separação entre as chamas usa `--republica-mark-cutout` (cor do fundo) |
| `republica-symbol-inverse.svg` | Branco, para usar sobre navy ou fotografia                                                         |
| `republica-app-icon.svg`       | Ícone 1024×1024 para iOS, Android, desktop e PWA. É quadrado; cada plataforma aplica a sua máscara |

- **Cores:** a chama interior do PNG é ligeiramente mais alaranjada (≈ `#F69E24`) do que o Dourado oficial `#F3B43F`. Usa-se o oficial, para coincidir com os tokens.
- **Reprodução:** `scripts/brand/` contém os scripts (`vectorize.py` → `variants.py` → `measure.py`, com potrace 1.16). Se o designer entregar um PNG de maior resolução, basta voltar a correr os três.
- **Nome e tagline:** "REPÚBLICA" e a tagline são compostos em texto ao lado do símbolo.
- **Pendente:** o vetor oficial do designer (símbolo + nome), quando existir, substitui estes ficheiros.

## Cor

### Paleta elemental (oficial)

| Token primitivo | Hex                                       | Origem                            |
| --------------- | ----------------------------------------- | --------------------------------- |
| `terra`         | `#8B4E35`                                 | mão castanha                      |
| `agua`          | `#1261A0`                                 | mão azul                          |
| `ar`            | `#68C5E8`                                 | mão azul-clara                    |
| `fogo`          | `#E6532D`                                 | tocha                             |
| `dourado`       | `#F3B43F`                                 | chama                             |
| `grafite`       | `#20252B`                                 | texto                             |
| `branco`        | `#FFFFFB`                                 | fundo claro                       |
| `navy`          | ≈ `#0B1B33` (valor exato a afinar na 1.2) | sidebar e fundo escuro da maqueta |

### Contraste medido (WCAG)

| Cor     | sobre branco | sobre grafite | sobre navy | Regra                                                          |
| ------- | ------------ | ------------- | ---------- | -------------------------------------------------------------- |
| Terra   | 6.5 ✅       | 2.4           | 2.7        | texto/ícone só em fundo claro                                  |
| Água    | 6.5 ✅       | 2.4           | 2.7        | links e ações em fundo claro; em fundo escuro usar Ar          |
| Ar      | 1.9 ❌       | 7.9 ✅        | 8.8 ✅     | **nunca** texto sobre branco; ótimo em escuro                  |
| Fogo    | 3.7 ⚠️       | 4.1 ⚠️        | 4.6 ✅     | só texto grande ou acentos; nunca em grandes áreas             |
| Dourado | 1.8 ❌       | 8.4 ✅        | 9.4 ✅     | fundo de botões **com texto escuro**; nunca texto sobre branco |

### Tokens semânticos

Os componentes usam **só** estes, nunca os primitivos diretamente.

| Token                                           | Claro                                 | Escuro                     |
| ----------------------------------------------- | ------------------------------------- | -------------------------- |
| `--color-bg-primary`                            | branco                                | navy                       |
| `--color-bg-secondary`                          | branco azulado (a afinar)             | navy mais claro            |
| `--color-surface`                               | branco + sombra                       | grafite/navy elevado       |
| `--color-text-primary`                          | grafite                               | branco                     |
| `--color-text-secondary`                        | grafite 70%                           | branco 70%                 |
| `--color-accent` (CTA principal)                | **dourado**, texto grafite            | **dourado**, texto grafite |
| `--color-accent-secondary` (links, foco, ações) | água                                  | ar                         |
| `--color-border`                                | prata                                 | branco 12%                 |
| `--color-success`                               | verde orgânico (a definir)            | idem, versão clara         |
| `--color-warning`                               | dourado escuro (a definir)            | dourado                    |
| `--color-danger`                                | vermelho distinto do Fogo (a definir) | idem, versão clara         |
| `--color-sidebar-bg`                            | **navy em ambos os temas**            | navy                       |

Categorias (etiquetas e gráficos), por ordem: água, terra, ar, verde, dourado, fogo. Cada etiqueta leva sempre texto e não depende só da cor.

### Tema

**Segue o sistema** por defeito (claro ou escuro). O utilizador pode escolher Claro, Escuro ou Sistema no Perfil; a preferência sincroniza entre dispositivos.

## Tipografia

| Token              | Fonte                                                  | Uso                                        |
| ------------------ | ------------------------------------------------------ | ------------------------------------------ |
| `--font-editorial` | **Cormorant Garamond** (alternativa: Playfair Display) | hero, citações, títulos editoriais grandes |
| `--font-heading`   | **Sora** (alternativa: Space Grotesk)                  | títulos de secção, cartões, UI de destaque |
| `--font-body`      | **Inter**                                              | texto, formulários, tabelas                |
| `--font-wordmark`  | só no logótipo (imagem/SVG)                            | "REPÚBLICA" em maiúsculas espaçadas        |

Hierarquia da folha oficial:

| Nível | Tamanho | Peso     |
| ----- | ------- | -------- |
| H1    | 48px    | Bold     |
| H2    | 36px    | Bold     |
| H3    | 28px    | SemiBold |
| H4    | 22px    | SemiBold |
| H5    | 18px    | Medium   |
| H6    | 16px    | Medium   |

Escala fluida na web (`clamp()`); no mobile respeita o tamanho de fonte do sistema. Fontes self-hosted (`next/font`, `expo-font`).

## Espaço, raio, sombra, movimento (folha oficial)

```text
--space-1 4px  --space-2 8px  --space-3 12px  --space-4 16px
--space-6 24px --space-8 32px --space-12 48px --space-16 64px

--radius-sm 4px  --radius-md 8px  --radius-lg 16px  --radius-xl 24px

--shadow-sm / --shadow-md / --shadow-lg   (suaves e azuladas no claro; no escuro, realce de borda)

--motion-fast 200ms   --motion-normal 300ms   --motion-slow 400ms
easing padrão: cubic-bezier(0.2, 0, 0, 1)
```

**Movimento da marca:** rotação suave do símbolo e "subida da chama" (splash e loading); fluxo contínuo. Com `prefers-reduced-motion`, tudo passa a estático ou fade.

## Iconografia

Traço aberto, formas circulares, setas de evolução, símbolos cívicos abstratos → **Lucide** (stroke 1.5–2). Os ícones de princípios usam um círculo com fundo suave e o ícone na cor da categoria.

## Botões

| Variante   | Visual                                                               |
| ---------- | -------------------------------------------------------------------- |
| Primário   | fundo dourado, texto grafite, `radius-xl` (pílula), seta → opcional  |
| Secundário | contorno (branco sobre imagem/escuro, grafite sobre claro), pílula   |
| Link       | texto água (claro) / ar (escuro) + seta →                            |
| Destrutivo | vermelho `danger`; só em ações irreversíveis, sempre com confirmação |

## Breakpoints

`mobile < 640` · `tablet 640–1023` · `desktop 1024–1439` · `large 1440–1919` · `ultrawide ≥ 1920`. **Mobile first.**

## Layout e navegação

| Largura                | Navegação                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| ≥ 1024 (web e desktop) | **Sidebar navy persistente** (logótipo, secções, cartão "Torne-se membro", utilizador) + barra superior (pesquisa, notificações, avatar) |
| < 1024 (web)           | Barra superior compacta + **barra inferior** (Início, Propostas, Ágora, Pesquisa, Perfil) + menu completo em drawer                      |
| Mobile nativo          | Tabs inferiores (igual ao web estreito)                                                                                                  |

## Componentes identificados na maqueta

Além da lista da secção 51 da [especificação](specification.md#51-componentes-ui):

| Componente                       | Descrição                                                                 |
| -------------------------------- | ------------------------------------------------------------------------- |
| `HeroBanner`                     | imagem de fundo + título editorial + 2 CTAs + cartão de citação em vidro  |
| `PrincipleStrip`                 | fila de princípios com ícone circular                                     |
| `FeaturedProposalCard`           | cartão grande com imagem, etiqueta "Destaque", CTA                        |
| `ImpactStats`                    | "O que já alcançámos" (só números reais ou DEMO)                          |
| `NewsListItem`                   | miniatura + categoria + data + título                                     |
| `AgendaItem`                     | bloco de data (dia/mês) + título + local/hora                             |
| `ProposalListItem`               | ícone de categoria, título, etiqueta, resumo, custo, prazo, `StatusBadge` |
| `StatusBadge`                    | estado da proposta com ícone + texto + cor                                |
| `DebateListItem`                 | avatar, nome, pergunta, contadores                                        |
| `IndicatorCard` / `IndicatorBar` | valor, variação, fonte; barra de progresso                                |
| `ProgressRing`                   | indicador circular de meta                                                |
| `VisionCard`                     | "Cabo Verde 2050" com imagem e CTA                                        |
| `AppPromo`                       | download da app (App Store / Google Play)                                 |
| `MemberCTA`                      | cartão na sidebar com barra de progresso                                  |

Os componentes de estado (`EmptyState`, `LoadingState`, `ErrorState`, `OfflineState`, `SyncStatus`) são obrigatórios em todos os ecrãs de dados.

## Imagens

As fotografias da maqueta não estão disponíveis como ficheiros. **Decisão: usar imagens temporárias** até a equipa entregar as finais (paisagens de Cabo Verde, pessoas reais com consentimento).

Regras para as temporárias:

- **Fonte:** fotografias com licença livre para uso comercial, preferindo paisagens de Cabo Verde. Exemplo: Unsplash, descarregadas e servidas por nós, sem hotlink.
- Cada imagem é registada em `assets/images/temp/CREDITS.md` com autor, fonte, licença e URL.
- Os ficheiros levam o prefixo `temp-` (ex.: `temp-hero-praia.avif`). Um teste no CI lista as `temp-` ainda em uso antes de um lançamento público.
- **Sem pessoas identificáveis** a representar membros ou dirigentes do movimento. Silhuetas, multidões desfocadas ou paisagens.
- Otimizadas na entrada: AVIF/WebP, no máximo 2560 px de largura, com `alt` descritivo.
