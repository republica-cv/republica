# Localização (i18n)

Implementação em `packages/localization`.

## Idiomas

| Código  | Idioma                                          | Estado                                                                                        |
| ------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pt-PT` | Português (norma europeia, usada em Cabo Verde) | idioma base                                                                                   |
| `pt-BR` | Português (Brasil)                              | previsto                                                                                      |
| `kea`   | Kriolu (Kabuverdianu)                           | previsto; a variante (Badiu, Sampadjudu) e a ortografia (ALUPEC) são a confirmar com a equipa |
| `en`    | Inglês                                          | interface em rascunho (a rever)                                                               |
| `fr`    | Francês                                         | previsto                                                                                      |
| `es`    | Espanhol                                        | previsto                                                                                      |

Nenhuma tradução é inventada para publicação. As traduções são feitas ou revistas por pessoas. A tradução automática pode servir como rascunho, sempre marcado como tal.

## Modelo: dois grupos (ADR-015)

| Grupo                            | Idiomas                                                                          | Endereço                                               | Indexado | Estado                                                               |
| -------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------ | -------- | -------------------------------------------------------------------- |
| **Traduzido por nós**            | Português (base)                                                                 | `/`                                                    | Sim      | Oficial                                                              |
|                                  | English                                                                          | `/en`                                                  | Sim      | Rascunho, a rever                                                    |
|                                  | Kriolu (`kea`)                                                                   | —                                                      | —        | **Em preparação** (`pnpm --filter @republica/localization coverage`) |
| **Tradução automática (Google)** | Français, Español, Deutsch, Italiano, Nederlands, Русский, العربية, 中文（简体） | `/fr`, `/es`, `/de`, `/it`, `/nl`, `/ru`, `/ar`, `/zh` | **Não**  | Indicativa, sempre com aviso                                         |

- **Ficheiros:** só `pt-PT.json`, `en.json` e `kea.json` (`packages/localization/messages/`). Os idiomas automáticos não têm ficheiro: a API traduz o português.
- **Deteção:** um navegador em inglês vai para `/en`; um navegador noutra língua fica em português. A tradução automática só acontece por escolha no seletor, que fica memorizada (cookie `NEXT_LOCALE`).
- **Aviso:** todas as páginas automáticas mostram "Tradução automática do Google. Pode conter erros. A versão oficial está em português." com ligação para o original.
- **Custos:** cache por texto e limite diário (`TRANSLATE_DAILY_CHAR_LIMIT`). Sem chave Google, os idiomas automáticos mostram o português com aviso.
- **Kriolu:** variante e ortografia (ALUPEC) a definir com a equipa de tradução; guia em `packages/localization/messages/README.md`.

## Regras

- **Nenhuma string visível no código.** Tudo por chave: `t('proposals.status.public')`.
- Formato ICU MessageFormat para plurais, género e variáveis.
- Datas, números e moedas com `Intl`, nunca formatados à mão.
- As chaves vivem em `packages/localization/messages/<idioma>.json`, agrupadas por área (`nav`, `home`, `proposals`…).
- Uma chave em falta ou com variáveis diferentes entre idiomas faz o CI falhar.
- **Navegador leve.** Componentes `'use client'` importam de `@republica/localization/locales` e `@republica/validation/constants` (só constantes), nunca dos índices: esses trazem todas as traduções, o analisador ICU e o Zod para o JavaScript da página.
- **Traduções no navegador:** só os namespaces globais (`GLOBAL_CLIENT_NAMESPACES`) e os que a página pede (`<ClientMessages namespaces={…}>`, `apps/web/src/i18n/client-messages.tsx`). Um componente cliente novo com um namespace novo tem de o acrescentar aí.

## Por plataforma

| Plataforma   | Biblioteca                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| Web e admin  | `next-intl`; o idioma vai no URL (`/en/propostas`) para SEO, com `hreflang`                                        |
| Cívica       | `next-intl`; o idioma vem do navegador (português ou inglês), sem prefixo no URL (não é indexado)                  |
| Desktop      | `i18next` + `react-i18next`                                                                                        |
| Mobile       | `use-intl` (o núcleo do `next-intl`: as mesmas mensagens ICU e o mesmo comportamento da web) + `expo-localization` |
| API          | Mensagens de erro e emails no idioma de `Accept-Language` ou da preferência do utilizador                          |
| Notificações | Geradas no servidor no idioma do destinatário                                                                      |
| IA           | Responde no idioma da pergunta; as citações mantêm o idioma original do documento                                  |

A preferência de idioma é sincronizada entre dispositivos ([synchronization.md](synchronization.md)).

## Conteúdo do CMS

As entidades de conteúdo têm traduções por locale (`content_translations`). Uma página sem tradução mostra a versão no idioma base, com o aviso "Disponível apenas em português".
