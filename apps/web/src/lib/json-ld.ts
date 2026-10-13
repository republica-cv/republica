/**
 * Serializa dados estruturados (Schema.org) para um <script type="application/ld+json">.
 * Escapa "<" para que nenhum texto consiga fechar o <script> (proteção XSS).
 */
const ESCAPED_LT = '\\' + 'u003c';

export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replaceAll('<', ESCAPED_LT);
}
