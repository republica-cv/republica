import {
  fromTranslatedHtml,
  GOOGLE_LANGUAGE_CODE,
  toTranslatableHtml,
  type MachineLocale,
} from '@republica/localization';
import { z } from 'zod';

/** Traduz textos de português para `target`, pela mesma ordem. Lança erro se o fornecedor falhar. */
export type Translator = (texts: string[], target: MachineLocale) => Promise<string[]>;

const responseSchema = z.object({
  data: z.object({ translations: z.array(z.object({ translatedText: z.string() })) }),
});

/** Limites da API v2 do Google: até 128 segmentos por pedido; ~30 000 caracteres recomendados. */
const MAX_SEGMENTS = 128;
const MAX_CHARS = 25_000;

function batches(texts: string[]): string[][] {
  const out: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const t of texts) {
    if (current.length && (current.length >= MAX_SEGMENTS || size + t.length > MAX_CHARS)) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(t);
    size += t.length;
  }
  if (current.length) out.push(current);
  return out;
}

/**
 * Google Cloud Translation (API v2, chave de API do lado do servidor).
 * Envia HTML para que `<span translate="no">` proteja o nome REPÚBLICA.
 */
export function createGoogleTranslator(apiKey: string, doFetch: typeof fetch = fetch): Translator {
  return async (texts, target) => {
    const results: string[] = [];
    for (const batch of batches(texts)) {
      const res = await doFetch(
        `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            q: batch.map(toTranslatableHtml),
            source: 'pt',
            target: GOOGLE_LANGUAGE_CODE[target],
            format: 'html',
          }),
        },
      );
      if (!res.ok) throw new Error(`Google Translation respondeu ${res.status}`);
      const parsed = responseSchema.parse(await res.json());
      if (parsed.data.translations.length !== batch.length) {
        throw new Error('Google Translation devolveu um número inesperado de traduções');
      }
      results.push(...parsed.data.translations.map((t) => fromTranslatedHtml(t.translatedText)));
    }
    return results;
  };
}
