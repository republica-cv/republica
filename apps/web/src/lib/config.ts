/**
 * Configuração do servidor web. Sem valores secretos: só URLs públicos e o ambiente.
 * Em desenvolvimento, sem variáveis, aponta para a API local.
 */
export const config = {
  appEnv: process.env.APP_ENV ?? 'development',
  /** URL público do site (canonical, sitemap, OpenGraph). */
  siteUrl: (process.env.PUBLIC_WEB_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  /** URL da API usado pelo servidor Next (pode ser interno). */
  apiUrl: (
    process.env.API_INTERNAL_URL ??
    process.env.PUBLIC_API_URL ??
    'http://localhost:4000'
  ).replace(/\/$/, ''),
  /** URL público da API (ligações que o navegador abre, ex.: descarregar PDFs). */
  publicApiUrl: (process.env.PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, ''),
  /** Supabase Auth (só no servidor Next: os tokens ficam em cookies httpOnly). */
  supabaseUrl: (process.env.SUPABASE_URL ?? '').replace(/\/$/, ''),
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
  /** Turnstile (Cloudflare), chave pública do registo. Vazia: sem CAPTCHA (só fora de staging/produção). */
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY ?? '',
  /** Segundos de cache das páginas públicas (ISR). */
  revalidateSeconds: 60,
} as const;

export const isProduction = config.appEnv === 'production';
