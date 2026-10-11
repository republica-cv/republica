import type { Database } from '@republica/database';
import { buildApp, type AppDependencies } from './app.ts';
import { loadConfig, type AppConfig } from './config/env.ts';

export const TEST_DATABASE_URL = 'postgresql://user:pass@localhost:5432/test';
export const TEST_SUPABASE_URL = 'https://test-project.supabase.co';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    ...loadConfig({
      DATABASE_URL: TEST_DATABASE_URL,
      SUPABASE_URL: TEST_SUPABASE_URL,
      APP_ENV: 'test',
      LOG_LEVEL: 'silent',
    }),
    ...overrides,
  };
}

/** App com uma BD falsa: para testes que não chegam a consultar dados. */
export function buildTestApp(overrides: Partial<AppDependencies> = {}) {
  return buildApp({
    config: testConfig(),
    db: {} as Database,
    checkDatabase: async () => undefined,
    ...overrides,
  });
}
