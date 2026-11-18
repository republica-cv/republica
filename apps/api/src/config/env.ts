import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

/** Variáveis vazias no .env.local contam como ausentes. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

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
      'http://localhost:3000,http://localhost:3001,http://localhost:1420,tauri://localhost,http://tauri.localhost',
    ),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),
  /** true atrás de um proxy (Railway, Caddy): necessário para obter o IP real no rate limiting. */
  TRUST_PROXY: booleanFromEnv.default(false),
  /** Google Cloud Translation (opcional). Sem chave, os idiomas automáticos ficam em português. */
  GOOGLE_TRANSLATE_API_KEY: z.string().min(1).optional(),
  /** Máximo de caracteres enviados ao tradutor por dia (controlo de custos). */
  TRANSLATE_DAILY_CHAR_LIMIT: z.coerce.number().int().nonnegative().default(200_000),
  /** Storage pelo protocolo S3 (ADR-002). Sem estas variáveis, os ficheiros ficam indisponíveis. */
  S3_ENDPOINT: optional(z.url({ protocol: /^https?$/ })),
  S3_REGION: optional(z.string().min(1)),
  S3_ACCESS_KEY_ID: optional(z.string().min(1)),
  S3_SECRET_ACCESS_KEY: optional(z.string().min(1)),
  S3_BUCKET_PRIVATE: optional(z.string().min(3)),
  /** Tamanho máximo de um ficheiro de documento (bytes). */
  DOCUMENT_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(20 * 1024 * 1024),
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
  /** null quando o storage não está configurado. */
  storage: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    privateBucket: string;
  } | null;
  documentMaxBytes: number;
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
    storage:
      e.S3_ENDPOINT && e.S3_REGION && e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY
        ? {
            endpoint: e.S3_ENDPOINT,
            region: e.S3_REGION,
            accessKeyId: e.S3_ACCESS_KEY_ID,
            secretAccessKey: e.S3_SECRET_ACCESS_KEY,
            privateBucket: e.S3_BUCKET_PRIVATE ?? 'republica-private',
          }
        : null,
    documentMaxBytes: e.DOCUMENT_MAX_BYTES,
  };
}
