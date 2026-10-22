import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AppConfig } from '../config/env.ts';

/**
 * Ficheiros privados (ADR-002): interface nossa, implementada pelo protocolo S3.
 * Funciona com o Supabase Storage, MinIO ou qualquer S3 (migração para VPS = trocar
 * as variáveis). Os ficheiros nunca são públicos: só ligações temporárias assinadas.
 */
/** Validade das ligações de download (curta: a ligação não deve circular). */
export const FILE_LINK_TTL_SECONDS = 300;

export interface FileStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  /** Ligação temporária para descarregar, com o nome de ficheiro indicado. */
  signedDownloadUrl(key: string, filename: string, ttlSeconds: number): Promise<string>;
  delete(key: string): Promise<void>;
}

/** Nome de ficheiro seguro para o cabeçalho Content-Disposition (só ASCII simples). */
export const safeFilename = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120) || 'documento.pdf';

export function createS3FileStore(storage: NonNullable<AppConfig['storage']>): FileStore {
  const client = new S3Client({
    endpoint: storage.endpoint,
    region: storage.region,
    forcePathStyle: true,
    credentials: { accessKeyId: storage.accessKeyId, secretAccessKey: storage.secretAccessKey },
  });
  const Bucket = storage.privateBucket;
  return {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }),
      );
    },
    signedDownloadUrl(key, filename, ttlSeconds) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ResponseContentDisposition: `attachment; filename="${safeFilename(filename)}"`,
          ResponseContentType: 'application/pdf',
        }),
        { expiresIn: ttlSeconds },
      );
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
  };
}

/** Armazenamento em memória (testes). */
export function createMemoryFileStore() {
  const files = new Map<string, { body: Uint8Array; contentType: string }>();
  const store: FileStore & { files: typeof files } = {
    files,
    async put(key, body, contentType) {
      files.set(key, { body, contentType });
    },
    async signedDownloadUrl(key, filename, ttlSeconds) {
      if (!files.has(key)) throw new Error(`ficheiro inexistente: ${key}`);
      return `https://ficheiros.test/${key}?filename=${safeFilename(filename)}&expires=${ttlSeconds}`;
    },
    async delete(key) {
      files.delete(key);
    },
  };
  return store;
}

/** Um PDF começa sempre por "%PDF-" (verifica-se o conteúdo, não o nome nem o tipo enviado). */
export const isPdf = (bytes: Uint8Array) =>
  bytes.length >= 5 && Buffer.from(bytes.subarray(0, 5)).toString('latin1') === '%PDF-';
