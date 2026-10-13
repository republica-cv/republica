# Mensagens da interface

| Ficheiro     | Idioma           | Estado                                                                 |
| ------------ | ---------------- | ---------------------------------------------------------------------- |
| `pt-PT.json` | Português (base) | Oficial. Todas as chaves nascem aqui.                                  |
| `en.json`    | Inglês           | Tradução nossa, em rascunho até revisão.                               |
| `kea.json`   | Kriolu           | **Em preparação.** Tradução nossa; entra no seletor a 100 % e revista. |

Os outros idiomas (fr, es, de, it, nl, ru, ar, zh) **não têm ficheiro**: são traduzidos
automaticamente pela API a partir de `pt-PT.json` (Google Cloud Translation, com cache).

## Traduzir para Kriolu

1. Copiar a chave de `pt-PT.json` para `kea.json` e traduzir o texto.
2. **Não traduzir** variáveis nem palavras-chave ICU: `{count}`, `{months, plural, one {…} other {…}}`
   — só o texto dentro das chavetas dos plurais.
3. `pnpm --filter @republica/localization coverage` mostra a percentagem e as chaves em falta.
4. Os testes verificam que as variáveis coincidem com o português.
