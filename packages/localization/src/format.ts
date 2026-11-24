/**
 * Formatação no idioma de quem lê, sempre com Intl (nunca à mão — docs/localization.md).
 * Sem dependências: segura para servidor, navegador e apps nativas
 * (`@republica/localization/format`).
 */

/** Data curta ("12 out. 2026"), no fuso de Cabo Verde. */
export function formatDate(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Atlantic/Cape_Verde',
  }).format(new Date(iso));
}

/** Data e hora ("12 out. 2026, 18:00"), no fuso de Cabo Verde. */
export function formatDateTime(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Atlantic/Cape_Verde',
  }).format(new Date(iso));
}

/** Percentagem sem casas decimais ("42 %" ou "42%", conforme o idioma). */
export function formatPercent(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    ratio,
  );
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** Valor monetário compacto ("1,2 M CVE"); null quando não há valor. */
export function formatMoney(value: string | null, currency: string, locale: string): string | null {
  if (value === null) return null;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value));
}

/**
 * Tamanho de um ficheiro, no idioma de quem lê (Intl, unidades localizadas):
 * menos de 1 MB em kB (mínimo 1 kB), a partir daí em MB com uma casa decimal.
 */
export function formatFileSize(bytes: number, locale: string): string {
  const kb = bytes / 1024;
  if (kb < 1024) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'kilobyte',
      maximumFractionDigits: 0,
    }).format(Math.max(1, Math.round(kb)));
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  }).format(kb / 1024);
}
