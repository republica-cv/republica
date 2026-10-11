import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createPrismaClient } from '@republica/database';
import { buildApp } from './app.ts';
import { loadConfig } from './config/env.ts';

// Em desenvolvimento, as variáveis vêm do .env.local da raiz. Em produção, do ambiente (Railway).
const rootEnv = join(process.cwd(), '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const config = loadConfig();
const db = createPrismaClient(config.databaseUrl);
const app = await buildApp({ config, db });

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'a encerrar');
  await app.close();
  await db.$disconnect();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.fatal({ err }, 'falha no arranque');
  await db.$disconnect();
  process.exit(1);
}
