import { randomUUID } from 'node:crypto';
import type { FastifyReply } from 'fastify';
import { ApiHttpError } from './errors.ts';
import type { FileStore } from '../storage/file-store.ts';

/**
 * O símbolo de uma organização (3B.5d): uma imagem pequena, PNG, JPEG ou WebP. Nunca SVG (pode
 * levar código). O tipo verifica-se pelo conteúdo, não pelo nome nem pelo tipo enviado.
 */
export const SYMBOL_MAX_BYTES = 512 * 1024;

export type SymbolType = 'image/png' | 'image/jpeg' | 'image/webp';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** O tipo da imagem pelos primeiros bytes; null se não for PNG, JPEG nem WebP. */
export function symbolType(bytes: Uint8Array): SymbolType | null {
  const head = Buffer.from(bytes.subarray(0, 12));
  if (head.length >= 8 && head.subarray(0, 8).equals(PNG)) return 'image/png';
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    head.length >= 12 &&
    head.toString('latin1', 0, 4) === 'RIFF' &&
    head.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const EXTENSION: Record<SymbolType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

/** A chave no storage: um nome novo a cada carregamento (as ligações em cache mudam com ele). */
export const symbolKey = (organizationId: string, type: SymbolType) =>
  `organizations/${organizationId}/symbol/${randomUUID()}.${EXTENSION[type]}`;

/** A versão do símbolo (o nome do ficheiro), para as ligações; null sem símbolo. */
export const symbolVersion = (key: string | null) =>
  key ? (key.split('/').pop()?.split('.')[0] ?? null) : null;

/**
 * Envia o símbolo (3B.5d). Com a versão certa no URL (`?v=`), fica em cache para sempre (um
 * símbolo novo tem outra versão); sem ela, por pouco tempo.
 */
export async function sendSymbol(
  fileStore: FileStore | null,
  key: string | null,
  version: string | undefined,
  reply: FastifyReply,
  /** `private` no painel (organizações ainda por verificar não são públicas). */
  scope: 'public' | 'private' = 'public',
) {
  if (!key) throw new ApiHttpError('NOT_FOUND');
  if (!fileStore) throw new ApiHttpError('SERVICE_UNAVAILABLE');
  const file = await fileStore.read(key, SYMBOL_MAX_BYTES);
  if (!file) throw new ApiHttpError('NOT_FOUND');
  const current = version !== undefined && version === symbolVersion(key);
  return reply
    .header('cache-control', `${scope}, ${current ? 'max-age=31536000, immutable' : 'max-age=300'}`)
    .header('x-content-type-options', 'nosniff')
    .header('content-security-policy', "default-src 'none'")
    .type(file.contentType)
    .send(Buffer.from(file.body));
}
