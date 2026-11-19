/**
 * Gera src-tauri/tauri.generated.conf.json (junto ao tauri.conf.json com --config) com a
 * CSP desta build: a WebView só fala com a API e o Supabase indicados nas variáveis de
 * ambiente (nenhum domínio fica escrito no código). Em desenvolvimento, como o
 * vite.config.ts, lê do .env.local da raiz só o SUPABASE_URL.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const rootEnvFile = here('../../../.env.local');
const rootEnv = existsSync(rootEnvFile) ? parseEnv(readFileSync(rootEnvFile, 'utf8')) : {};

const origin = (url) => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};

const api = origin(process.env.VITE_API_URL || 'http://localhost:4000');
const supabase = origin(process.env.VITE_SUPABASE_URL || rootEnv.SUPABASE_URL);
const connect = ["'self'", 'ipc:', 'http://ipc.localhost', api, supabase].filter(Boolean);

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  // data: para o código QR da ativação do MFA (SVG gerado pelo fornecedor).
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src ${connect.join(' ')}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

writeFileSync(
  here('../src-tauri/tauri.generated.conf.json'),
  `${JSON.stringify({ app: { security: { csp } } }, null, 2)}\n`,
);
console.warn(`CSP: connect-src ${connect.join(' ')}`);
