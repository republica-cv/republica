import { z } from 'zod';
import { themePreferenceSchema } from './account';
import { idSchema, localeSchema } from './common';

/**
 * Sincronização entre dispositivos (ADR-007, docs/synchronization.md): preferências e
 * itens guardados. O servidor é a autoridade; os clientes pedem as alterações desde o
 * último cursor.
 */
const isoDateTime = z.iso.datetime({ offset: true });

// ───────────────────────── Preferências ─────────────────────────

export const preferencesSchema = z.object({
  locale: localeSchema,
  theme: themePreferenceSchema,
  reducedMotion: z.boolean(),
  fontScale: z.number(),
});
export type Preferences = z.infer<typeof preferencesSchema>;

/**
 * Alterar preferências: só os campos enviados. Em conflito entre dispositivos, vence por
 * campo a alteração mais recente (hora do servidor).
 */
export const updatePreferencesSchema = z
  .object({
    locale: localeSchema,
    theme: themePreferenceSchema,
    reducedMotion: z.boolean(),
    /** Escala do texto (acessibilidade): 80 % a 200 %. */
    fontScale: z.number().min(0.8).max(2),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Indique pelo menos um campo.' });
export type UpdatePreferences = z.infer<typeof updatePreferencesSchema>;

// ───────────────────────── Itens guardados ─────────────────────────

export const SAVED_TARGET_TYPES = ['proposal', 'post', 'document'] as const;
export const savedTargetTypeSchema = z.enum(SAVED_TARGET_TYPES);
export type SavedTargetType = z.infer<typeof savedTargetTypeSchema>;

export const savedItemParamsSchema = z.object({
  targetType: savedTargetTypeSchema,
  targetId: idSchema,
});
export type SavedItemRef = z.infer<typeof savedItemParamsSchema>;

/** Item guardado, com o essencial para o mostrar numa lista (sem segundo pedido). */
export const savedItemSchema = savedItemParamsSchema.extend({
  title: z.string(),
  slug: z.string(),
  savedAt: isoDateTime,
});
export type SavedItem = z.infer<typeof savedItemSchema>;

// ───────────────────────── Alterações desde o cursor ─────────────────────────

export const syncChangesQuerySchema = z.object({
  /** Cursor devolvido no pedido anterior. Sem ele: o estado completo. */
  since: isoDateTime.optional(),
});

export const syncChangesSchema = z.object({
  /** Guardar e enviar no pedido seguinte. */
  cursor: isoDateTime,
  /** null quando as preferências não mudaram desde o cursor. */
  preferences: preferencesSchema.nullable(),
  saved: z.object({
    /** Guardados (ou guardados de novo) desde o cursor. */
    upserts: z.array(savedItemSchema),
    /** Retirados desde o cursor (ou deixaram de ser públicos). */
    deletes: z.array(savedItemParamsSchema),
  }),
});
export type SyncChanges = z.infer<typeof syncChangesSchema>;
