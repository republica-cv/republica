import { randomBytes } from 'node:crypto';

/** "Água para Santiago!" → "agua-para-santiago" (sem acentos, só [a-z0-9-]). */
export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
      .replace(/-+$/, '') || 'conteudo'
  );
}

/**
 * Primeiro slug livre: base, base-2, base-3… (único por idioma).
 * `taken` diz se um slug já existe (consulta à BD feita por quem chama).
 */
export async function uniqueSlug(
  base: string,
  taken: (slug: string) => Promise<boolean>,
): Promise<string> {
  for (let n = 1; n <= 30; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 95)}-${n}`;
    if (!(await taken(candidate))) return candidate;
  }
  return `${base.slice(0, 90)}-${randomBytes(4).toString('hex')}`;
}
