# ADR-015 — Idiomas em dois grupos: tradução nossa + tradução automática (Google)

- **Estado:** Aceite (2026-10-13)
- **Data:** 2026-10-13

## Problema

A plataforma serve Cabo Verde e a diáspora (Europa, Américas, África). Traduzir tudo por pessoas para muitos idiomas não é viável no início, mas deixar sem acesso quem não lê português ou inglês exclui uma parte da diáspora.

## Opções consideradas

1. **Só idiomas traduzidos por pessoas:** qualidade máxima, cobertura mínima.
2. **Widget do Google Tradutor no navegador:** grátis, mas o Google deixou de o oferecer a sites novos; carrega scripts e cookies do Google; não funciona nas apps mobile e desktop; aspeto e aviso pouco controláveis.
3. **Google Cloud Translation pela nossa API, com cache:** pago por uso, controlo total, igual em web, mobile e desktop.

## Decisão (escolha do fundador)

Dois grupos no seletor de idioma:

| Grupo                            | Idiomas                                          | Endereço        | Indexado                             |
| -------------------------------- | ------------------------------------------------ | --------------- | ------------------------------------ |
| **Traduzido por nós**            | pt-PT (base), en; **kea (Kriolu) em preparação** | `/`, `/en`      | Sim, com hreflang                    |
| **Tradução automática (Google)** | fr, es, de, it, nl, ru, ar, zh (simplificado)    | `/fr`, `/es`, … | **Não** (`noindex`, fora do sitemap) |

Opção 3, com estas regras:

- **A API só traduz texto nosso:** as mensagens da interface (`GET /api/v1/i18n/:lang/messages`) e os conteúdos publicados (parâmetro `translate` nas rotas de propostas, notícias e documentos). Nunca texto enviado pelo cliente, para que ninguém use a nossa conta como tradutor gratuito.
- **Cache na BD** (`machine_translations`, chave = hash do texto): cada texto é traduzido uma única vez por idioma; editar um conteúdo gera nova tradução.
- **Limite diário de caracteres** (`TRANSLATE_DAILY_CHAR_LIMIT`, `machine_translation_usage`): acima dele, fica o original em português com aviso.
- **Mensagens ICU seguras:** só os textos literais vão ao tradutor; variáveis e plurais são preservados.
- **Nome protegido:** "REPÚBLICA" nunca é traduzido (`<span translate="no">`).
- **Aviso obrigatório** em todas as páginas automáticas, com ligação para o original em português. O português é sempre a versão oficial.
- **Deteção pelo navegador só para idiomas nossos:** um navegador em francês fica em português; a tradução automática só por escolha explícita, que fica memorizada (cookie).
- **Kriolu:** tradução nossa, ficheiro `kea.json`; entra no seletor quando chegar a 100 % e estiver revisto.

## Consequências

- Custo por caracteres traduzidos (Google Cloud Translation: cerca de 20 USD por milhão de caracteres; a cache limita-o a conteúdo novo ou alterado).
- É precisa uma conta Google Cloud com faturação e uma chave de API restrita à Cloud Translation API.
- Sem chave, tudo continua a funcionar: os idiomas automáticos mostram o português com o aviso de "tradução indisponível".
- Árabe: o texto fica traduzido mas o layout mantém a orientação da esquerda para a direita (aceitável para tradução indicativa; RTL completo fica para avaliação futura).

## Plataformas afetadas

Web (seletor, rotas, aviso); API (tradução e cache); mobile e desktop reutilizam as mesmas rotas da API.

## Estratégia de migração

O tradutor está atrás da interface `Translator` (`apps/api/src/translation/`): trocar de fornecedor (ex.: DeepL) é escrever outro adaptador. A cache guarda o fornecedor de cada tradução.

## Impacto

- **Manutenção:** sem ficheiros por idioma automático; só português e inglês (e Kriolu) são mantidos por pessoas.
- **Segurança e privacidade:** só conteúdo público é enviado ao Google, a partir do servidor; o navegador do utilizador nunca fala com o Google.
- **Desempenho:** páginas automáticas geradas a pedido e em cache (ISR); mensagens memorizadas 10 minutos na API.
