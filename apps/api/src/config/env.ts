import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const envSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Transaction pooler do Supabase (porta 6543). */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** URL do projeto Supabase; o emissor dos tokens é <SUPABASE_URL>/auth/v1. */
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Origens web autorizadas (CORS), separadas por vírgulas. Apps nativas não enviam Origin. */
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:3000,http://localhost:3001,tauri://localhost,http://tauri.localhost',
    ),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),
  /** true atrás de um proxy (Railway, Caddy): necessário para obter o IP real no rate limiting. */
  TRUST_PROXY: booleanFromEnv.default(false),
  /** Google Cloud Translation (opcional). Sem chave, os idiomas automáticos ficam em português. */
  GOOGLE_TRANSLATE_API_KEY: z.string().min(1).optional(),
  /** Máximo de caracteres enviados ao tradutor por dia (controlo de custos). */
  TRANSLATE_DAILY_CHAR_LIMIT: z.coerce.number().int().nonnegative().default(200_000),
});

export interface AppConfig {
  appEnv: 'development' | 'test' | 'staging' | 'production';
  host: string;
  port: number;
  databaseUrl: string;
  auth: { issuer: string };
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  corsOrigins: string[];
  rateLimit: { max: number; timeWindow: string };
  trustProxy: boolean;
  translation: { googleApiKey: string | null; dailyCharLimit: number };
}

/** Lê e valida a configuração. Falha no arranque com uma mensagem clara se faltar algo. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Configuração inválida da API:\n${problems.join('\n')}`);
  }
  const e = parsed.data;
  return {
    appEnv: e.APP_ENV,
    host: e.HOST,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    auth: { issuer: `${e.SUPABASE_URL.replace(/\/$/, '')}/auth/v1` },
    logLevel: e.LOG_LEVEL,
    corsOrigins: e.CORS_ORIGINS.split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    rateLimit: { max: e.RATE_LIMIT_MAX, timeWindow: e.RATE_LIMIT_WINDOW },
    trustProxy: e.TRUST_PROXY,
    translation: {
      googleApiKey: e.GOOGLE_TRANSLATE_API_KEY ?? null,
      dailyCharLimit: e.TRANSLATE_DAILY_CHAR_LIMIT,
    },
  };
}
