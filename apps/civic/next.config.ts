import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Desenvolvimento: lê do .env.local da raiz SÓ as variáveis públicas de que o espaço
 * cívico precisa (nunca a secret key nem a base de dados). Staging/produção: variáveis
 * do Vercel.
 */
const CIVIC_ENV = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'PUBLIC_API_URL',
  'PUBLIC_WEB_URL',
  'CIVIC_URL',
];
const rootEnv = join(import.meta.dirname, '..', '..', '.env.local');
if (existsSync(rootEnv)) {
  const parsed = parseEnv(readFileSync(rootEnv, 'utf8'));
  for (const key of CIVIC_ENV) {
    // Só valores preenchidos: atribuir `undefined` a process.env grava o texto "undefined".
    const value = parsed[key];
    if (value && process.env[key] === undefined) process.env[key] = value;
  }
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  transpilePackages: [
    '@republica/ui',
    '@republica/geo',
    '@republica/design-system',
    '@republica/localization',
    '@republica/api-client',
    '@republica/validation',
    '@republica/auth',
  ],
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // Páginas pessoais (a sessão decide o que se vê): nunca em caches partilhadas.
          // Fora dos motores de busca: os conteúdos públicos são indexados no site.
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'private, no-store' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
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

export default withNextIntl(nextConfig);
