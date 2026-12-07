import { defineConfig, devices } from '@playwright/test';

const CIVIC_PORT = 3102;
const API_PORT = 4100;
const isCI = Boolean(process.env.CI);

/**
 * E2E do espaço cívico contra a API simulada da web (apps/web/e2e/mock-api.mjs), que
 * também simula o Supabase Auth: sem base de dados nem segredos.
 * No CI usa o build de produção (`next start`); localmente, `next dev`.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${CIVIC_PORT}`,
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
        ? `pnpm exec next start --port ${CIVIC_PORT}`
        : `pnpm exec next dev --port ${CIVIC_PORT}`,
      url: `http://localhost:${CIVIC_PORT}/entrar`,
      timeout: 180_000,
      reuseExistingServer: !isCI,
      env: {
        API_INTERNAL_URL: `http://localhost:${API_PORT}`,
        APP_ENV: 'test',
        CIVIC_URL: `http://localhost:${CIVIC_PORT}`,
        PUBLIC_WEB_URL: 'http://localhost:3100',
        SUPABASE_URL: `http://localhost:${API_PORT}`,
        SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
      },
    },
  ],
});
