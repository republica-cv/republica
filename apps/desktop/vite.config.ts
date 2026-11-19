import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

/**
 * Autenticação (ADR-004): endereço e chave PUBLICÁVEL do Supabase. Em desenvolvimento,
 * como na web e no mobile, lêem-se do .env.local da raiz SÓ estas duas variáveis (nunca a
 * secret key nem a base de dados). Builds: VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.
 */
function publicAuthEnv() {
  const file = fileURLToPath(new URL('../../.env.local', import.meta.url));
  const root = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  return {
    url: process.env.VITE_SUPABASE_URL || root.SUPABASE_URL || '',
    key: process.env.VITE_SUPABASE_PUBLISHABLE_KEY || root.SUPABASE_PUBLISHABLE_KEY || '',
  };
}
const auth = publicAuthEnv();

/**
 * SPA da app de desktop (ADR-005). O Tauri serve o resultado do build na WebView; em
 * desenvolvimento, carrega este servidor (porta fixa, que o tauri.conf.json conhece).
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(auth.url),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(auth.key),
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Sem limpar o ecrã: os erros do Rust (tauri dev) continuam visíveis.
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    // WebView2 (Windows) e WKWebView/WebKitGTK recentes.
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
});
