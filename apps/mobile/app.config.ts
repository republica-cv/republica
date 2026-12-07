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

/**
 * Ligações do site que abrem na app (2.11): os caminhos de app-links.json (os mesmos de
 * APP_LINK_PREFIXES em @republica/deep-links; um teste confirma). O domínio vem do
 * ambiente (staging ou produção); por defeito, o oficial.
 */
function appLinks(): { hosts: string[]; pathPrefixes: string[] } {
  const file = JSON.parse(readFileSync(join(__dirname, 'app-links.json'), 'utf8')) as {
    hosts: string[];
    pathPrefixes: string[];
  };
  const fromEnv = process.env.EXPO_PUBLIC_LINK_HOSTS?.split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  return { hosts: fromEnv?.length ? fromEnv : file.hosts, pathPrefixes: file.pathPrefixes };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = rootPublicEnv();
  const links = appLinks();
  const base = config as ExpoConfig;
  return {
    ...base,
    ios: { ...base.ios, associatedDomains: links.hosts.map((host) => `applinks:${host}`) },
    android: {
      ...base.android,
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: links.hosts.flatMap((host) =>
            links.pathPrefixes.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })),
          ),
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    extra: {
      ...config.extra,
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? env.SUPABASE_URL ?? null,
      supabasePublishableKey:
        process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_PUBLISHABLE_KEY ?? null,
    },
  };
};
