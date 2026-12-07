import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 3100;
const API_PORT = 4100;
const isCI = Boolean(process.env.CI);

/**
 * E2E da web contra uma API simulada (e2e/mock-api.mjs): sem base de dados nem segredos.
 * No CI usa o build de produção (`next start`); localmente, `next dev`.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    colorScheme: 'light',
    // Navegador em português: sem isto, a deteção de idioma envia para /en (ver teste próprio).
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
      command: `node e2e/mock-api.mjs ${API_PORT}`,
      url: `http://localhost:${API_PORT}/health`,
      // Sem estado: pode reutilizar a que o CI já arrancou para o build.
      reuseExistingServer: true,
    },
    {
      command: isCI
        ? `pnpm exec next start --port ${WEB_PORT}`
        : `pnpm exec next dev --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 180_000,
      reuseExistingServer: !isCI,
      env: {
        API_INTERNAL_URL: `http://localhost:${API_PORT}`,
        APP_ENV: 'test',
        PUBLIC_WEB_URL: `http://localhost:${WEB_PORT}`,
        // O registo chama a API a partir do navegador (ADR-016).
        PUBLIC_API_URL: `http://localhost:${API_PORT}`,
        // Supabase Auth simulado pela mesma API de testes (e2e/mock-auth.mjs).
        SUPABASE_URL: `http://localhost:${API_PORT}`,
        SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
        // Espaço cívico (2.12): as consultas ligam para ele.
        CIVIC_URL: 'http://localhost:3102',
        // Ligações das apps (2.11a): valores de teste para os ficheiros de /.well-known.
        APPLE_TEAM_ID: 'E2ETEAM01',
        ANDROID_CERT_SHA256: 'AA:BB:CC',
      },
    },
  ],
});
