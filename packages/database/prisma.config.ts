import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'prisma/config';

// As variáveis vivem no .env.local da raiz do monorepo (docs/supabase-setup.md).
// No CI e em produção vêm do ambiente; o ficheiro não existe lá.
const rootEnv = join(import.meta.dirname, '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// Migrações usam o Session pooler (porta 5432); a API usa o Transaction pooler.
// Sem DIRECT_URL, `prisma generate` funciona (CI sem BD); migrate/seed falham com erro claro.
const directUrl = process.env.DIRECT_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  ...(directUrl ? { datasource: { url: directUrl } } : {}),
});
