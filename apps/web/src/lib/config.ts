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
  /** Entrar com Google (ADR-017): ID público do cliente OAuth. Vazio: sem o botão. */
  googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? '',
  /** Espaço cívico (2.12, civica.republica.cv). Vazio: o site não liga para ele. */
  civicUrl: (process.env.CIVIC_URL ?? '').replace(/\/$/, ''),
  /** Painel das organizações (ADR-019, gestao.republica.cv). Vazio: sem a ligação para registar. */
  consoleUrl: (process.env.CONSOLE_URL ?? '').replace(/\/$/, ''),
  /** Segundos de cache das páginas públicas (ISR). */
  revalidateSeconds: 60,
  /**
   * Ligações que abrem nas apps (2.11): a equipa Apple que assina a app iOS e as impressões
   * digitais (SHA-256) do certificado da app Android, separadas por vírgulas. Vazias: os
   * ficheiros de verificação do domínio não são publicados.
   */
  appleTeamId: process.env.APPLE_TEAM_ID ?? '',
  androidCertFingerprints: (process.env.ANDROID_CERT_SHA256 ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
} as const;

export const isProduction = config.appEnv === 'production';
