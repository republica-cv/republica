# ADR-018 — Relatórios em PDF gerados na API, etiquetados e com a letra da marca

- **Estado:** Aceite (2026-12-28)
- **Data:** 2026-12-28

## Problema

A Fase 3 prevê exportar a Transparência e o Observatório em CSV e em PDF. O CSV serve para analisar os dados. O PDF serve para guardar, imprimir ou anexar: o relatório do ano ou de um indicador, com a fonte e a data, igual em qualquer aparelho. Tem de funcionar a partir do site, do telemóvel e do computador, nos idiomas com tradução nossa, e de ser legível por leitores de ecrã.

## Opções consideradas

1. **Imprimir a página no navegador** (folha de estilo de impressão). Não custa nada, mas não existe no telemóvel nem no computador, e o resultado muda com o navegador.
2. **Navegador sem interface no servidor** (Chromium a imprimir a página). Fica igual ao site, mas junta centenas de MB à imagem da API e é lento a arrancar.
3. **PDF desenhado na API com o `pdfkit`.** É JavaScript puro (MIT), gera PDF etiquetado (PDF/UA) e embute a letra.

## Decisão

Opção 3.

- **Endereços públicos:** `GET /api/v1/finance/report.pdf?year=&locale=` e `GET /api/v1/indicators/:slug/report.pdf?locale=`. Os dados são os mesmos do resumo e do indicador (só o que já é público), e as apps só abrem a ligação, como no CSV.
- **Idioma:** `locale` entre os idiomas com tradução nossa (`pt-PT`, `en`). Os outros caem no português, porque a tradução automática não se aplica a documentos para guardar. Os textos vêm de `@republica/localization` (namespace `reports`, mais os da Transparência e do Observatório) e são formatados com o `intl-messageformat`, o motor ICU do `use-intl` e do `next-intl`, com as mesmas regras de plural do site. O `use-intl` não serve aqui, porque importa o React, que a imagem da API não tem.
- **Acessibilidade:** PDF 1.7 etiquetado (`PDF/UA`), com o idioma do documento, o título, os cabeçalhos (`H1` e `H2`), parágrafos e tabelas com cabeçalho. Os gráficos são `Figure` com texto alternativo, e os mesmos valores aparecem sempre numa tabela. O cabeçalho e o rodapé de cada página são marcados como artefactos.
- **Documento oficial, com a identidade da marca (ADR-011):**
  - faixa azul-noite no topo da primeira página, com o símbolo em vetor, o nome em Cormorant Garamond espaçado, o lema com os pontos a dourado e o tipo de documento («Relatório de Transparência», «Ficha de indicador»);
  - título em Cormorant Garamond, títulos de secção em Sora com o traço dourado, e texto e tabelas em Inter;
  - caixa com os dados do documento (período, moeda, tema, unidade, data de emissão), resumo em cartões, e cabeçalho e rodapé da marca em todas as páginas.
  - O símbolo vem de `docs/brand/svg/republica-symbol.svg` (as cinco camadas da paleta), convertido por `apps/api/scripts/brand-symbol.mjs` para `reports/symbol.ts`. Se o vetor mudar, volta a correr-se o script.
- **Letras:** Inter, Sora e Cormorant Garamond (OFL) do `@fontsource` 5, em WOFF e no subconjunto latino, que inclui os acentos portugueses, o «ñ», o «€» e o «$» do escudo. A versão 6 do `@fontsource` só traz WOFF2, e o `fontkit` falha a subdividir os glifos compostos nesse formato.
- **Cores:** as do design system: o azul-noite da barra lateral, o dourado, o texto, as bordas e a cor validada dos gráficos (`chart-series`).
- **Conteúdo:**
  - Transparência: totais, receitas e despesas por categoria, doações por tipo de doador (nunca nomes), organizações que mais receberam e mês a mês.
  - Observatório: valor mais recente e variação, gráfico de linha, fonte com ligação, metodologia e todos os valores.
  - Ambos levam a data de geração, a ligação para a página e, fora da produção, o aviso **DEMO**.
- **Custo:** gerar um PDF demora dezenas de milissegundos. Cada IP tem um limite próprio de 30 pedidos por minuto, e a resposta fica em cache 60 segundos, como o CSV.

## Consequências

- **A API ganha estas dependências:** `pdfkit`, `intl-messageformat` e as letras `@fontsource/inter`, `@fontsource/sora` e `@fontsource/cormorant-garamond` (versão 5). As letras vão para a imagem com as outras dependências de produção.
- **O desenho é código, não CSS.** Mudanças de aspeto no site não chegam sozinhas ao PDF. As secções do PDF seguem as da página e partilham os textos.
- **Só o subconjunto latino da Inter.** Um carácter fora dele (por exemplo, numa fonte de dados estrangeira) aparece como glifo em falta. Se acontecer, junta-se o `latin-ext`.
- **Validação PDF/UA:** o `pdfkit` gera a estrutura, mas não a valida. Antes do lançamento, passam-se os dois relatórios num validador (PAC ou veraPDF), e isso fica registado em `docs/accessibility.md`.
