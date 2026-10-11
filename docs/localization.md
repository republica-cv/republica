# Localização (i18n)

Implementação em `packages/localization`.

## Idiomas

| Código  | Idioma                                          | Estado                                                                                        |
| ------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pt-PT` | Português (norma europeia, usada em Cabo Verde) | idioma base                                                                                   |
| `pt-BR` | Português (Brasil)                              | previsto                                                                                      |
| `kea`   | Kriolu (Kabuverdianu)                           | previsto; a variante (Badiu, Sampadjudu) e a ortografia (ALUPEC) são a confirmar com a equipa |
| `en`    | Inglês                                          | previsto                                                                                      |
| `fr`    | Francês                                         | previsto                                                                                      |
| `es`    | Espanhol                                        | previsto                                                                                      |

Nenhuma tradução é inventada para publicação. As traduções são feitas ou revistas por pessoas. A tradução automática pode servir como rascunho, sempre marcado como tal.

## Regras

- **Nenhuma string visível no código.** Tudo por chave: `t('proposals.status.public')`.
- Formato ICU MessageFormat para plurais, género e variáveis.
- Datas, números e moedas com `Intl`, nunca formatados à mão.
- As chaves vivem em `packages/localization/locales/<locale>/<namespace>.json`.
- Uma chave em falta faz o CI falhar no idioma base e cai no idioma base nos restantes.

## Por plataforma

| Plataforma   | Biblioteca                                                                                |
| ------------ | ----------------------------------------------------------------------------------------- |
| Web e admin  | `next-intl`; o idioma vai no URL (`/en/propostas`) para SEO, com `hreflang`               |
| Desktop      | `i18next` + `react-i18next`                                                               |
| Mobile       | `i18next` + `expo-localization`                                                           |
| API          | Mensagens de erro e emails no idioma de `Accept-Language` ou da preferência do utilizador |
| Notificações | Geradas no servidor no idioma do destinatário                                             |
| IA           | Responde no idioma da pergunta; as citações mantêm o idioma original do documento         |

A preferência de idioma é sincronizada entre dispositivos ([synchronization.md](synchronization.md)).

## Conteúdo do CMS

As entidades de conteúdo têm traduções por locale (`content_translations`). Uma página sem tradução mostra a versão no idioma base, com o aviso "Disponível apenas em português".
