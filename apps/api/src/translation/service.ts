import { createHash } from 'node:crypto';
import type { MachineLocale } from '@republica/localization';
import type { MachineTranslationInfo } from '@republica/validation';
import type { TranslationStore } from './store.ts';
import type { Translator } from './translator.ts';

export interface TranslationResult {
  texts: string[];
  status: MachineTranslationInfo['status'];
}

export interface TranslationService {
  /**
   * Traduz textos do português para `target`. Nunca lança erro: o que não puder ser
   * traduzido (sem fornecedor, limite diário, falha) fica em português e o estado indica-o.
   */
  translate(texts: string[], target: MachineLocale): Promise<TranslationResult>;
  readonly enabled: boolean;
}

const hash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const today = () => new Date(new Date().toISOString().slice(0, 10));

export interface TranslationServiceDeps {
  store: TranslationStore;
  /** null quando não há chave configurada: tudo fica em português. */
  translator: Translator | null;
  /** Máximo de caracteres enviados ao fornecedor por dia (controlo de custos). */
  dailyCharLimit: number;
  onError?: (err: unknown) => void;
}

export function createTranslationService({
  store,
  translator,
  dailyCharLimit,
  onError,
}: TranslationServiceDeps): TranslationService {
  return {
    enabled: translator !== null,

    async translate(texts, target) {
      const unique = [...new Set(texts.filter((t) => t.trim() !== ''))];
      const hashes = new Map(unique.map((t) => [t, hash(t)]));
      const cached = await store.find([...hashes.values()], target);
      const missing = unique.filter((t) => !cached.has(hashes.get(t) ?? ''));

      const fresh = new Map<string, string>();
      let complete = missing.length === 0;

      if (missing.length > 0 && translator) {
        const chars = missing.reduce((sum, t) => sum + t.length, 0);
        const day = today();
        if ((await store.usage(day)) + chars <= dailyCharLimit) {
          try {
            const translated = await translator(missing, target);
            await store.addUsage(day, chars);
            const rows = missing.map((sourceText, i) => ({
              sourceHash: hashes.get(sourceText) ?? hash(sourceText),
              sourceText,
              translatedText: translated[i] ?? sourceText,
            }));
            await store.save(rows, target, 'google');
            for (const r of rows) fresh.set(r.sourceText, r.translatedText);
            complete = true;
          } catch (err) {
            onError?.(err);
          }
        }
      }

      const out = texts.map((t) => {
        if (t.trim() === '') return t;
        return cached.get(hashes.get(t) ?? '') ?? fresh.get(t) ?? t;
      });
      const translatedCount = unique.length - (complete ? 0 : missing.length);
      const status =
        unique.length === 0 || complete
          ? 'translated'
          : translatedCount === 0
            ? 'unavailable'
            : 'partial';
      return { texts: out, status };
    },
  };
}
