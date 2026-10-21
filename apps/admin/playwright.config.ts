import { defineConfig, devices } from '@playwright/test';

const ADMIN_PORT = 3101;
const API_PORT = 4100;
const isCI = Boolean(process.env.CI);

/**
 * E2E do painel contra a API simulada da web (apps/web/e2e/mock-api.mjs), que também
 * simula o Supabase Auth: sem base de dados nem segredos.
 * No CI usa o build de produção (`next start`); localmente, `next dev`.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${ADMIN_PORT}`,
    trace: 'retain-on-failure',
    colorScheme: 'light',
    locale: 'pt-PT',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: `node ../web/e2e/mock-api.mjs ${API_PORT}`,
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: true,
    },
    {
      command: isCI
        ? `pnpm exec next start --port ${ADMIN_PORT}`
        : `pnpm exec next dev --port ${ADMIN_PORT}`,
      url: `http://localhost:${ADMIN_PORT}/entrar`,
      timeout: 180_000,
      reuseExistingServer: !isCI,
      env: {
        API_INTERNAL_URL: `http://localhost:${API_PORT}`,
        APP_ENV: 'test',
        ADMIN_URL: `http://localhost:${ADMIN_PORT}`,
        SUPABASE_URL: `http://localhost:${API_PORT}`,
        SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
      },
    },
  ],
});
