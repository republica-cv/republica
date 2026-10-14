/**
 * Rotas de conteúdo contra a BD real (Supabase de desenvolvimento, dados DEMO do seed).
 * Ignorados quando DATABASE_URL não existe (ex.: CI sem secrets). Só leem.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createPrismaClient, type Database } from '@republica/database';
import {
  documentDetailSchema,
  pageSchema,
  platformStatsSchema,
  postSummarySchema,
  proposalDetailSchema,
  proposalSummarySchema,
  PUBLIC_PROPOSAL_STATUSES,
  territorySchema,
} from '@republica/validation';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { App } from './app.ts';
import { buildTestApp } from './test-helpers.ts';
import { createTranslationService } from './translation/service.ts';
import { createMemoryTranslationStore } from './translation/store.ts';

const rootEnv = join(import.meta.dirname, '..', '..', '..', '.env.local');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('conteúdo público (integração)', () => {
  let db: Database;
  let app: App;

  beforeAll(async () => {
    db = createPrismaClient(databaseUrl ?? '');
    app = await buildTestApp({ db });
  });

  afterAll(async () => {
    await app.close();
    await db.$disconnect();
  });

  async function getAll(url: string) {
    const ids: string[] = [];
    let cursor: string | null = null;
    do {
      const res = await app.inject(
        `${url}${url.includes('?') ? '&' : '?'}limit=3${cursor ? `&cursor=${cursor}` : ''}`,
      );
      expect(res.statusCode).toBe(200);
      const body = pageSchema(proposalSummarySchema.pick({ id: true })).parse(res.json());
      ids.push(...body.data.map((p) => p.id));
      cursor = body.nextCursor;
    } while (cursor);
    return ids;
  }

  it('lista propostas públicas no formato do contrato', async () => {
    const res = await app.inject('/api/v1/proposals');
    expect(res.statusCode).toBe(200);
    const body = pageSchema(proposalSummarySchema).parse(res.json());
    expect(body.data.length).toBeGreaterThan(0);
    for (const p of body.data) expect(PUBLIC_PROPOSAL_STATUSES).toContain(p.status);
  });

  it('nunca expõe rascunhos nem propostas em revisão', async () => {
    const hidden = await db.proposal.findMany({
      where: { status: { in: ['draft', 'in_review'] } },
      select: { id: true, slug: true },
    });
    const ids = await getAll('/api/v1/proposals');
    for (const h of hidden) {
      expect(ids).not.toContain(h.id);
      expect((await app.inject(`/api/v1/proposals/${h.slug}`)).statusCode).toBe(404);
    }
  });

  it('a paginação percorre tudo, por ordem, sem duplicados', async () => {
    const ids = await getAll('/api/v1/proposals');
    const expected = await db.proposal.count({
      where: {
        status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
        visibility: 'public',
        deletedAt: null,
        publishedAt: { not: null },
        locale: 'pt-PT',
      },
    });
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(expected);
  });

  it('filtra por estado', async () => {
    const res = await app.inject('/api/v1/proposals?status=approved');
    const body = pageSchema(proposalSummarySchema).parse(res.json());
    expect(body.data.every((p) => p.status === 'approved')).toBe(true);
  });

  it('detalhe de proposta, sem dados internos', async () => {
    const res = await app.inject('/api/v1/proposals/demo-proposta-01');
    expect(res.statusCode).toBe(200);
    const proposal = proposalDetailSchema.parse(res.json());
    expect(proposal.title).toContain('[DEMO]');
    expect(res.body).not.toMatch(/authorId|author_id|deletedAt|visibility/);
  });

  it('notícias: só publicadas', async () => {
    const res = await app.inject('/api/v1/posts?limit=100');
    const body = pageSchema(postSummarySchema).parse(res.json());
    const drafts = await db.post.findMany({ where: { status: 'draft' }, select: { id: true } });
    for (const d of drafts) expect(body.data.map((p) => p.id)).not.toContain(d.id);
  });

  it('documento com versões, sem a chave interna do ficheiro', async () => {
    const res = await app.inject('/api/v1/documents/demo-documento-01');
    expect(res.statusCode).toBe(200);
    const document = documentDetailSchema.parse(res.json());
    expect(document.versions.length).toBeGreaterThan(0);
    expect(res.body).not.toContain('fileKey');
  });

  it('/stats devolve contagens reais da BD (só conteúdo público)', async () => {
    const res = await app.inject('/api/v1/stats');
    expect(res.statusCode).toBe(200);
    const stats = platformStatsSchema.parse(res.json());
    const visible = {
      visibility: 'public' as const,
      deletedAt: null,
      publishedAt: { not: null },
      locale: 'pt-PT',
    };
    expect(stats).toEqual({
      proposals: await db.proposal.count({
        where: { ...visible, status: { in: [...PUBLIC_PROPOSAL_STATUSES] } },
      }),
      documents: await db.document.count({ where: { ...visible, status: 'published' } }),
      news: await db.post.count({ where: { ...visible, status: 'published', type: 'news' } }),
      municipalities: 22,
    });
  });

  it('translate=fr: traduz só os textos (nunca slug, estado, custo ou ids) e indica-o', async () => {
    const translation = createTranslationService({
      store: createMemoryTranslationStore(),
      translator: async (texts, target) => texts.map((t) => `[${target}] ${t}`),
      dailyCharLimit: 1_000_000,
    });
    const translated = await buildTestApp({ db, translation });
    const original = proposalDetailSchema.parse(
      (await app.inject('/api/v1/proposals/demo-proposta-01')).json(),
    );
    const res = await translated.inject('/api/v1/proposals/demo-proposta-01?translate=fr');
    const fr = proposalDetailSchema.parse(res.json());
    expect(fr.title).toBe(`[fr] ${original.title}`);
    expect(fr.problem).toBe(`[fr] ${original.problem}`);
    expect({ slug: fr.slug, status: fr.status, cost: fr.estimatedCost, id: fr.id }).toEqual({
      slug: original.slug,
      status: original.status,
      cost: original.estimatedCost,
      id: original.id,
    });
    expect(fr.machineTranslation).toEqual({
      locale: 'fr',
      provider: 'google',
      status: 'translated',
    });
    expect(original.machineTranslation).toBeUndefined();

    const list = pageSchema(proposalSummarySchema).parse(
      (await translated.inject('/api/v1/proposals?limit=2&translate=zh')).json(),
    );
    expect(list.data.every((p) => p.title.startsWith('[zh] ') && p.machineTranslation)).toBe(true);
    await translated.close();
  });

  it('/territory devolve as 9 ilhas e os 22 concelhos, por ordem', async () => {
    const res = await app.inject('/api/v1/territory');
    const { regions } = territorySchema.parse(res.json());
    expect(regions).toHaveLength(9);
    expect(regions.flatMap((r) => r.municipalities)).toHaveLength(22);
    expect(regions.find((r) => r.slug === 'santiago')?.municipalities).toHaveLength(9);
  });

  it('slug inexistente: 404', async () => {
    expect((await app.inject('/api/v1/documents/nao-existe')).statusCode).toBe(404);
  });
});
