import type { NextConfig } from 'next';
import { withSerwist } from '@serwist/turbopack';
import createNextIntlPlugin from 'next-intl/plugin';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Desenvolvimento: lê do .env.local da raiz SÓ as variáveis públicas de que a web
 * precisa (nunca a secret key nem a base de dados). Staging/produção: variáveis do Vercel.
 */
const WEB_ENV = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'PUBLIC_WEB_URL',
  'PUBLIC_API_URL',
  'TURNSTILE_SITE_KEY',
  'GOOGLE_OAUTH_CLIENT_ID',
  'APPLE_TEAM_ID',
  'ANDROID_CERT_SHA256',
  'CIVIC_URL',
  'CONSOLE_URL',
];
const rootEnv = join(import.meta.dirname, '..', '..', '.env.local');
if (existsSync(rootEnv)) {
  const parsed = parseEnv(readFileSync(rootEnv, 'utf8'));
  for (const key of WEB_ENV) {
    // Só valores preenchidos: atribuir `undefined` a process.env grava o texto "undefined".
    const value = parsed[key];
    if (value && process.env[key] === undefined) process.env[key] = value;
  }
}

/** Páginas com dados pessoais: nunca guardadas para uso offline. */
const PERSONAL_PAGES = [
  'entrar',
  'perfil',
  'conta',
  'recuperar-password',
  'criar-conta',
  'confirmar-email',
  'notificacoes',
  // Sondagens (2.6b): mostram se a pessoa já respondeu.
  'agora/sondagens',
  // Consultas (2.7b): idem.
  'agora/consultas',
  // Ágora (2.8b): apoiar, seguir e fazer parte de grupos.
  'agora/debates',
  'agora/grupos',
  // Agenda (2.9b): mostra em que eventos me inscrevi.
  'agenda',
  // Voluntariado (2.10b): o meu perfil, sugestões e candidaturas.
  'participar/voluntario',
];

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Packages do monorepo consumidos como código-fonte TypeScript.
  transpilePackages: [
    '@republica/ui',
    '@republica/geo',
    '@republica/design-system',
    '@republica/localization',
    '@republica/api-client',
    '@republica/deep-links',
    '@republica/validation',
    '@republica/auth',
  ],
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      // Páginas com dados pessoais (com ou sem prefixo de idioma): marca explícita para o
      // service worker nunca as guardar no dispositivo (src/sw/sw.ts).
      ...PERSONAL_PAGES.flatMap((page) =>
        [`/${page}/:path*`, `/:locale/${page}/:path*`].map((source) => ({
          source,
          headers: [{ key: 'X-Republica-Personal', value: '1' }],
        })),
      ),
      {
        // O service worker tem de ser sempre verificado (versões novas chegam logo).
        source: '/serwist/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-cache, max-age=0, must-revalidate' }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

// PWA (Serwist, docs/pwa.md) + i18n.
export default withSerwist(withNextIntl(nextConfig));
