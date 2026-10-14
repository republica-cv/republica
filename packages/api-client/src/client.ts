import {
  apiErrorSchema,
  documentDetailSchema,
  documentSummarySchema,
  meSchema,
  pageSchema,
  platformStatsSchema,
  postDetailSchema,
  postSummarySchema,
  sessionSchema,
  proposalDetailSchema,
  proposalSummarySchema,
  territorySchema,
  type ApiErrorCode,
  type DocumentListQuery,
  type Locale,
  type MachineLocale,
  type PostListQuery,
  type ProposalListQuery,
} from '@republica/validation';
import { z } from 'zod';

/** Erro da API (formato único, docs/api.md) ou de rede. O cliente traduz pelo `code`. */
export class ApiClientError extends Error {
  constructor(
    readonly code: ApiErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE',
    readonly status: number,
    readonly requestId: string | null = null,
    readonly details: { path: string; issue: string }[] = [],
  ) {
    super(code);
    this.name = 'ApiClientError';
  }
}

export interface ApiClientOptions {
  /** Ex.: https://api.republica.cv (sem /api/v1). */
  baseUrl: string;
  /** Idioma das mensagens de erro e, por defeito, do conteúdo pedido. */
  locale?: Locale;
  /** Tradução automática do conteúdo (idiomas do grupo "Google"). */
  translate?: MachineLocale;
  /** Token de sessão, quando existir (rotas autenticadas). */
  getAccessToken?: () => Promise<string | null> | string | null;
  /** Identificador do dispositivo registado (header X-Device-Id). */
  deviceId?: string;
  /** fetch alternativo (testes, Next.js com cache, React Native). */
  fetch?: typeof fetch;
  /** Opções extra por pedido (ex.: `{ next: { revalidate: 60 } }` no Next.js). */
  requestInit?: RequestInit & Record<string, unknown>;
}

type Query = Record<string, string | number | undefined>;

function toSearch(query: Query | undefined): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) params.set(k, String(v));
  const s = params.toString();
  return s ? `?${s}` : '';
}

export function createApiClient(options: ApiClientOptions) {
  const base = options.baseUrl.replace(/\/$/, '');
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);

  async function request<T extends z.ZodType>(
    schema: T,
    path: string,
    init: { method?: string; query?: Query; body?: unknown } = {},
  ): Promise<z.infer<T>> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.locale) headers['Accept-Language'] = options.locale;
    if (options.deviceId) headers['X-Device-Id'] = options.deviceId;
    const token = await options.getAccessToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}${toSearch(init.query)}`, {
        ...options.requestInit,
        method: init.method ?? 'GET',
        headers,
        ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
      });
    } catch {
      throw new ApiClientError('NETWORK_ERROR', 0);
    }

    const requestId = res.headers.get('x-request-id');
    const json: unknown = res.status === 204 ? null : await res.json().catch(() => undefined);

    if (!res.ok) {
      const parsed = apiErrorSchema.safeParse(json);
      if (parsed.success) {
        const e = parsed.data.error;
        throw new ApiClientError(e.code, res.status, e.requestId, e.details);
      }
      throw new ApiClientError('INVALID_RESPONSE', res.status, requestId);
    }

    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiClientError('INVALID_RESPONSE', res.status, requestId);
    return parsed.data;
  }

  /** Acrescenta o idioma do conteúdo e, se configurado, a tradução automática pedida. */
  const withLocale = <
    Q extends { locale?: Locale | undefined; translate?: MachineLocale | undefined },
  >(
    q: Q,
  ): Q => ({
    ...q,
    ...(options.locale && !q.locale && { locale: options.locale }),
    ...(options.translate && !q.translate && { translate: options.translate }),
  });

  return {
    stats: () => request(platformStatsSchema, '/stats', { query: withLocale({}) }),

    territory: () => request(territorySchema, '/territory'),

    proposals: {
      list: (query: Partial<ProposalListQuery> = {}) =>
        request(pageSchema(proposalSummarySchema), '/proposals', { query: withLocale(query) }),
      get: (slug: string, locale?: Locale) =>
        request(proposalDetailSchema, `/proposals/${encodeURIComponent(slug)}`, {
          query: withLocale({ locale }),
        }),
    },

    posts: {
      list: (query: Partial<PostListQuery> = {}) =>
        request(pageSchema(postSummarySchema), '/posts', { query: withLocale(query) }),
      get: (slug: string, locale?: Locale) =>
        request(postDetailSchema, `/posts/${encodeURIComponent(slug)}`, {
          query: withLocale({ locale }),
        }),
    },

    documents: {
      list: (query: Partial<DocumentListQuery> = {}) =>
        request(pageSchema(documentSummarySchema), '/documents', { query: withLocale(query) }),
      get: (slug: string, locale?: Locale) =>
        request(documentDetailSchema, `/documents/${encodeURIComponent(slug)}`, {
          query: withLocale({ locale }),
        }),
    },

    me: {
      get: () => request(meSchema, '/me'),
      sessions: {
        list: () => request(z.object({ data: z.array(sessionSchema) }), '/me/sessions'),
        /** Terminar uma sessão (a atual equivale a sair). */
        revoke: (id: string) =>
          request(z.null(), `/me/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        revokeOthers: () =>
          request(z.object({ revoked: z.number().int() }), '/me/sessions/revoke-others', {
            method: 'POST',
          }),
      },
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
