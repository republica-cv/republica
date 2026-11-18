import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração da app = app.json + endereços públicos. Como na web (next.config.ts),
 * em desenvolvimento lê do .env.local da raiz SÓ as variáveis públicas do Supabase
 * (nunca a secret key nem a base de dados). Builds: variáveis EXPO_PUBLIC_*.
 */
const PUBLIC_ENV = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'] as const;

function rootPublicEnv(): Partial<Record<(typeof PUBLIC_ENV)[number], string>> {
  const file = join(__dirname, '..', '..', '.env.local');
  if (!existsSync(file)) return {};
  const parsed = parseEnv(readFileSync(file, 'utf8'));
  return Object.fromEntries(PUBLIC_ENV.map((key) => [key, parsed[key] || undefined]));
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = rootPublicEnv();
  return {
    ...(config as ExpoConfig),
    extra: {
      ...config.extra,
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? null,
      supabasePublishableKey:
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY ?? null,
    },
  };
};
