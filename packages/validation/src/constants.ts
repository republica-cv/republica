/**
 * Constantes sem dependências (sem Zod): seguras para o bundle do navegador
 * (`@republica/validation/constants`). Os schemas que as usam estão nos outros módulos.
 */

/** Idiomas suportados (docs/localization.md). `pt-PT` é o idioma base. */
export const LOCALES = ['pt-PT', 'pt-BR', 'kea', 'en', 'fr', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE = 'pt-PT' satisfies Locale;

/**
 * Idiomas por tradução AUTOMÁTICA (Google), a partir do português. Não são idiomas de
 * conteúdo: nunca são indexados e levam sempre aviso (docs/localization.md).
 */
export const MACHINE_LOCALES = ['fr', 'es', 'de', 'it', 'nl', 'ru', 'ar', 'zh'] as const;
export type MachineLocale = (typeof MACHINE_LOCALES)[number];

/** Password nova: 10 a 72 caracteres (limite do bcrypt). Sem regras de composição (NIST 800-63B). */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72;
