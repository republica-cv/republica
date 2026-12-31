import { createHash } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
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

/** O que a API verifica num ficheiro carregado diretamente (sem confiar no cliente). */
export interface StoredFileInfo {
  sizeBytes: number;
  /** Conteúdo começa por "%PDF-". */
  isPdf: boolean;
  /** SHA-256 em hex; null quando o ficheiro excede o limite (nem chega a ser lido). */
  checksum: string | null;
}

export interface FileStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  /**
   * Ligação temporária para o navegador enviar o ficheiro diretamente (PUT). O tipo e o
   * tamanho ficam assinados: um envio com outro tamanho é recusado pelo storage.
   */
  signedUploadUrl(
    key: string,
    contentType: string,
    sizeBytes: number,
    ttlSeconds: number,
  ): Promise<string>;
  /** Tamanho, tipo pelo conteúdo e SHA-256 (em streaming). null se o ficheiro não existir. */
  inspect(key: string, maxBytes: number): Promise<StoredFileInfo | null>;
  /** Ligação temporária para descarregar, com o nome de ficheiro indicado. */
  signedDownloadUrl(key: string, filename: string, ttlSeconds: number): Promise<string>;
  /**
   * O conteúdo de um ficheiro pequeno (ex.: o símbolo de uma organização, 3B.5d), para a API o
   * servir ela mesma. null se não existir ou se exceder `maxBytes`.
   */
  read(key: string, maxBytes: number): Promise<{ body: Uint8Array; contentType: string } | null>;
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
    signedUploadUrl(key, contentType, sizeBytes, ttlSeconds) {
      return getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket,
          Key: key,
          ContentType: contentType,
          ContentLength: sizeBytes,
        }),
        { expiresIn: ttlSeconds },
      );
    },
    async inspect(key, maxBytes) {
      let sizeBytes: number;
      try {
        sizeBytes =
          (await client.send(new HeadObjectCommand({ Bucket, Key: key }))).ContentLength ?? 0;
      } catch (error) {
        const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
        if (e.name === 'NotFound' || e.$metadata?.httpStatusCode === 404) return null;
        throw error;
      }
      if (sizeBytes > maxBytes) return { sizeBytes, isPdf: false, checksum: null };
      const { Body } = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return fingerprint(sizeBytes, Body as AsyncIterable<Uint8Array>);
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
    async read(key, maxBytes) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        if ((res.ContentLength ?? 0) > maxBytes || !res.Body) return null;
        const body = await res.Body.transformToByteArray();
        return { body, contentType: res.ContentType ?? 'application/octet-stream' };
      } catch (error) {
        const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
        if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
        throw error;
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
  };
}

/** Lê o conteúdo uma vez: SHA-256 de tudo e os primeiros bytes para reconhecer o PDF. */
async function fingerprint(
  sizeBytes: number,
  chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>,
): Promise<StoredFileInfo> {
  const hash = createHash('sha256');
  let head = Buffer.alloc(0);
  for await (const chunk of chunks) {
    hash.update(chunk);
    if (head.length < 5)
      head = Buffer.concat([head, Buffer.from(chunk.subarray(0, 5 - head.length))]);
  }
  return { sizeBytes, isPdf: isPdf(head), checksum: hash.digest('hex') };
}

/** Armazenamento em memória (testes). */
export function createMemoryFileStore() {
  const files = new Map<string, { body: Uint8Array; contentType: string }>();
  const store: FileStore & { files: typeof files } = {
    files,
    async put(key, body, contentType) {
      files.set(key, { body, contentType });
    },
    async signedUploadUrl(key, contentType, sizeBytes, ttlSeconds) {
      return `https://ficheiros.test/upload/${encodeURIComponent(key)}?size=${sizeBytes}&expires=${ttlSeconds}`;
    },
    async inspect(key, maxBytes) {
      const file = files.get(key);
      if (!file) return null;
      const sizeBytes = file.body.length;
      if (sizeBytes > maxBytes) return { sizeBytes, isPdf: false, checksum: null };
      return fingerprint(sizeBytes, [file.body]);
    },
    async signedDownloadUrl(key, filename, ttlSeconds) {
      if (!files.has(key)) throw new Error(`ficheiro inexistente: ${key}`);
      return `https://ficheiros.test/${key}?filename=${safeFilename(filename)}&expires=${ttlSeconds}`;
    },
    async read(key, maxBytes) {
      const file = files.get(key);
      return file && file.body.length <= maxBytes ? file : null;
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
