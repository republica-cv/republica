import { z } from 'zod';
import { ApiHttpError } from './errors.ts';

/**
 * Cursor opaco para paginação por data de publicação (desc) e id (desc, desempate).
 * Codificado em base64url para que os clientes não dependam do formato interno.
 */
const cursorSchema = z.object({ p: z.iso.datetime(), i: z.uuid() });

export interface PublishedCursor {
  publishedAt: Date;
  id: string;
}

export function encodeCursor({ publishedAt, id }: PublishedCursor): string {
  return Buffer.from(JSON.stringify({ p: publishedAt.toISOString(), i: id })).toString('base64url');
}

export function decodeCursor(cursor: string): PublishedCursor {
  try {
    const parsed = cursorSchema.parse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')),
    );
    return { publishedAt: new Date(parsed.p), id: parsed.i };
  } catch {
    throw new ApiHttpError('BAD_REQUEST', [{ path: 'cursor', issue: 'invalid' }]);
  }
}

/** Condição Prisma "depois do cursor" para ordenação (publishedAt desc, id desc). */
export function afterCursor(cursor: string | undefined) {
  if (!cursor) return {};
  const { publishedAt, id } = decodeCursor(cursor);
  return {
    OR: [{ publishedAt: { lt: publishedAt } }, { publishedAt, id: { lt: id } }],
  };
}

/**
 * Pede `limit + 1` linhas; se vier a mais, há página seguinte.
 * Devolve os itens da página e o cursor para a próxima.
 */
export function paginate<T extends { id: string; publishedAt: Date | null }>(
  rows: T[],
  limit: number,
) {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last?.publishedAt
      ? encodeCursor({ publishedAt: last.publishedAt, id: last.id })
      : null;
  return { page, nextCursor };
}

/** O mesmo cursor, para listas ordenadas por outra data (ex.: CMS por `updatedAt`). */
export function afterCursorBy<F extends string>(field: F, cursor: string | undefined) {
  if (!cursor) return {};
  const { publishedAt: at, id } = decodeCursor(cursor);
  return { OR: [{ [field]: { lt: at } }, { [field]: at, id: { lt: id } }] };
}

export function paginateBy<T extends { id: string }>(
  rows: T[],
  limit: number,
  dateOf: (row: T) => Date,
) {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last ? encodeCursor({ publishedAt: dateOf(last), id: last.id }) : null;
  return { page, nextCursor };
}
