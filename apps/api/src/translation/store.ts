import type { Database } from '@republica/database';

export interface CachedTranslation {
  sourceHash: string;
  sourceText: string;
  translatedText: string;
}

/** Cache das traduções e contador de consumo diário. */
export interface TranslationStore {
  find(hashes: string[], target: string): Promise<Map<string, string>>;
  save(rows: CachedTranslation[], target: string, provider: string): Promise<void>;
  usage(day: Date): Promise<number>;
  addUsage(day: Date, characters: number): Promise<void>;
}

const SOURCE_LANG = 'pt-PT';

export function createPrismaTranslationStore(db: Database): TranslationStore {
  return {
    async find(hashes, target) {
      if (hashes.length === 0) return new Map();
      const rows = await db.machineTranslation.findMany({
        where: { sourceLang: SOURCE_LANG, targetLang: target, sourceHash: { in: hashes } },
        select: { sourceHash: true, translatedText: true },
      });
      return new Map(rows.map((r) => [r.sourceHash, r.translatedText]));
    },
    async save(rows, target, provider) {
      if (rows.length === 0) return;
      await db.machineTranslation.createMany({
        data: rows.map((r) => ({ ...r, sourceLang: SOURCE_LANG, targetLang: target, provider })),
        skipDuplicates: true,
      });
    },
    async usage(day) {
      const row = await db.machineTranslationUsage.findUnique({ where: { day } });
      return row?.characters ?? 0;
    },
    async addUsage(day, characters) {
      await db.machineTranslationUsage.upsert({
        where: { day },
        create: { day, characters, requests: 1 },
        update: { characters: { increment: characters }, requests: { increment: 1 } },
      });
    },
  };
}

/** Implementação em memória (testes). */
export function createMemoryTranslationStore(): TranslationStore & {
  rows: Map<string, string>;
  daily: Map<string, number>;
} {
  const rows = new Map<string, string>();
  const daily = new Map<string, number>();
  const dayKey = (d: Date) => d.toISOString().slice(0, 10);
  return {
    rows,
    daily,
    async find(hashes, target) {
      return new Map(
        hashes.flatMap((h) => {
          const t = rows.get(`${target}:${h}`);
          return t === undefined ? [] : [[h, t] as const];
        }),
      );
    },
    async save(list, target) {
      for (const r of list) rows.set(`${target}:${r.sourceHash}`, r.translatedText);
    },
    async usage(day) {
      return daily.get(dayKey(day)) ?? 0;
    },
    async addUsage(day, characters) {
      daily.set(dayKey(day), (daily.get(dayKey(day)) ?? 0) + characters);
    },
  };
}
