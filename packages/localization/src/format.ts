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
