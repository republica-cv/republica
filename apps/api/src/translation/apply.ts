import type { MachineLocale, MachineTranslationInfo } from '@republica/validation';
import type { TranslationService } from './service.ts';

/**
 * Traduz campos de texto de vários itens com UM pedido ao serviço (cache + lote).
 * Sem `target`, devolve os itens sem alterações.
 */
export async function translateItems<T extends object, K extends keyof T>(
  service: TranslationService,
  items: T[],
  fields: readonly K[],
  target: MachineLocale | undefined,
): Promise<(T & { machineTranslation?: MachineTranslationInfo })[]> {
  if (!target || items.length === 0) return items;

  const slots: { item: number; field: K }[] = [];
  const texts: string[] = [];
  items.forEach((item, i) => {
    for (const field of fields) {
      const value = item[field];
      if (typeof value === 'string' && value.trim() !== '') {
        slots.push({ item: i, field });
        texts.push(value);
      }
    }
  });

  const { texts: translated, status } = await service.translate(texts, target);
  const out = items.map((item) => ({ ...item }));
  slots.forEach(({ item, field }, i) => {
    (out[item] as Record<K, unknown>)[field] = translated[i];
  });
  const info: MachineTranslationInfo = { locale: target, provider: 'google', status };
  return out.map((item) => ({ ...item, machineTranslation: info }));
}

/** Variante de `translateItems` para um único item (páginas de detalhe). */
export async function translateOne<T extends object, K extends keyof T>(
  service: TranslationService,
  item: T,
  fields: readonly K[],
  target: MachineLocale | undefined,
): Promise<T & { machineTranslation?: MachineTranslationInfo }> {
  const [out] = await translateItems(service, [item], fields, target);
  return out ?? item;
}

/** Campos de texto traduzidos em cada tipo de conteúdo (nunca slugs, ids, códigos ou valores). */
export const TRANSLATED_FIELDS = {
  proposalSummary: ['title', 'summary'],
  proposalDetail: [
    'title',
    'summary',
    'problem',
    'diagnosis',
    'objective',
    'solution',
    'beneficiaries',
    'fundingSource',
  ],
  postSummary: ['title', 'excerpt', 'coverImageAlt'],
  postDetail: ['title', 'excerpt', 'coverImageAlt', 'body'],
  documentSummary: ['title', 'description'],
  documentDetail: ['title', 'description'],
} as const;
