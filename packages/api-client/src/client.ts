import {
  adminChapterListSchema,
  adminChapterSchema,
  adminCommunityListSchema,
  adminCommunitySchema,
  adminFinanceEntryPageSchema,
  adminFinanceEntrySchema,
  adminIndicatorListSchema,
  adminIndicatorSchema,
  apiErrorSchema,
  cmsDocumentSchema,
  cmsDocumentSummarySchema,
  cmsPostSchema,
  cmsPostSummarySchema,
  cmsProposalSchema,
  cmsProposalSummarySchema,
  documentDetailSchema,
  documentSummarySchema,
  documentUploadTicketSchema,
  fileLinkSchema,
  meSchema,
  pageSchema,
  platformStatsSchema,
  postDetailSchema,
  postSummarySchema,
  sessionSchema,
  proposalDetailSchema,
  proposalSummarySchema,
  territorySchema,
  preferencesSchema,
  savedItemSchema,
  syncChangesSchema,
  adminFlagSchema,
  flagsResponseSchema,
  registerResponseSchema,
  googleAuthResponseSchema,
  endorsementStateSchema,
  notificationPageSchema,
  notificationPreferencesSchema,
  unreadCountSchema,
  commentPageSchema,
  commentSchema,
  moderationItemSchema,
  moderationPageSchema,
  reportReceivedSchema,
  membershipSchema,
  myMembershipSchema,
  adminPollPageSchema,
  adminPollSchema,
  pollPageSchema,
  pollSchema,
  type AdminPollListQuery,
  adminConsultationPageSchema,
  adminConsultationSchema,
  consultationPageSchema,
  consultationReportSchema,
  consultationSchema,
  type AdminConsultationListQuery,
  type ConsultationAnswer,
  type ConsultationCreate,
  type ConsultationListQuery,
  type ConsultationUpdate,
  debatePageSchema,
  debateSchema,
  debateModerationItemSchema,
  debateModerationPageSchema,
  followStateSchema,
  groupPageSchema,
  groupSchema,
  groupModerationItemSchema,
  groupModerationPageSchema,
  adminEventPageSchema,
  adminApplicationListSchema,
  adminOpportunityPageSchema,
  adminOpportunitySchema,
  myApplicationListSchema,
  myApplicationSchema,
  myVolunteerSchema,
  notifyMatchesResultSchema,
  opportunityMatchListSchema,
  opportunityPageSchema,
  opportunitySchema,
  type ApplicationCreate,
  type OpportunityCreate,
  type OpportunityListQuery,
  type OpportunityUpdate,
  type VolunteerOpportunityStatus,
  type VolunteerProfileInput,
  adminEventSchema,
  eventAttendeePageSchema,
  eventPageSchema,
  eventRegistrationSchema,
  eventSchema,
  type EventCancel,
  type EventCreate,
  type EventListQuery,
  type EventStatus,
  type EventUpdate,
  type DebateCreate,
  type DebateListQuery,
  type GroupCreate,
  type PollCreate,
  type PollListQuery,
  type PollUpdate,
  type ApiErrorCode,
  type Platform,
  type UpdateFlag,
  type PasswordReset,
  type Register,
  type GoogleSignIn,
  type GoogleSignUp,
  type MarkRead,
  type UpdateNotificationPreferences,
  type CreateComment,
  type CreateReport,
  type ReportCategory,
  type MembershipDecision,
  type MembershipRequest,
  type OnboardingStep,
  type SavedTargetType,
  type UpdatePreferences,
  type ContentStatus,
  type DocumentCreate,
  type DocumentUpdate,
  type PostCreate,
  type PostUpdate,
  type ProposalCreate,
  type ProposalStatus,
  type ProposalUpdate,
  type DocumentListQuery,
  type Locale,
  type MachineLocale,
  type PostListQuery,
  type ProposalListQuery,
  indicatorListSchema,
  indicatorSchema,
  type AdminIndicatorListQuery,
  type IndicatorCreate,
  type IndicatorListQuery,
  type IndicatorUpdate,
  type IndicatorValuesPut,
  financeEntryPageSchema,
  financeSummarySchema,
  type AdminFinanceListQuery,
  type FinanceEntryCreate,
  type FinanceEntryUpdate,
  type FinanceListQuery,
  type FinanceVoid,
  chapterDetailSchema,
  chapterListSchema,
  communityListSchema,
  communitySchema,
  territorySummarySchema,
  myOrganizationsSchema,
  organizationListSchema,
  organizationDetailSchema,
  consoleOrganizationListSchema,
  consoleOrganizationSchema,
  adminOrganizationListSchema,
  adminOrganizationSchema,
  organizationRequestResultSchema,
  type AdminOrganizationListQuery,
  type OrganizationDecision,
  type OrganizationRequest,
  teamListSchema,
  teamMemberSchema,
  type OrganizationListQuery,
  type OrganizationProfileUpdate,
  consoleMemberPageSchema,
  consoleMemberSchema,
  myOrganizationLinkSchema,
  organizationLinkSchema,
  type ConsoleMemberListQuery,
  type FiliationRequest,
  type TeamAdd,
  type ChapterCreate,
  type ChapterListQuery,
  type ChapterUpdate,
  type CommunityCreate,
  type CommunityListQuery,
  type CommunityUpdate,
  type TerritoryUnitStatus,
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

const cmsDocument = cmsDocumentSchema.extend({ version: z.number().int() });

const cmsQuery = (q: CmsListQuery<string>): Query => ({
  status: q.status,
  mine: q.mine === undefined ? undefined : String(q.mine),
  locale: q.locale,
  limit: q.limit,
  cursor: q.cursor,
});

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
    // Ficheiros vão em multipart (o fetch define o boundary); o resto em JSON.
    const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
    if (init.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}${toSearch(init.query)}`, {
        ...options.requestInit,
        method: init.method ?? 'GET',
        headers,
        ...(init.body !== undefined && {
          body: isForm ? (init.body as FormData) : JSON.stringify(init.body),
        }),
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

  /**
   * Gerir sondagens e consultas (rascunhos, publicar, fechar, apagar): as mesmas rotas no
   * painel da plataforma (`/admin/…`) e no de cada organização (`/console/organizations/:slug/…`,
   * 3B.7). Cada painel só vê as do seu dono.
   */
  const pollsAt = (path: string) => ({
    list: (q: Partial<AdminPollListQuery> = {}) =>
      request(adminPollPageSchema, path, {
        query: { phase: q.phase, limit: q.limit, cursor: q.cursor },
      }),
    get: (id: string) => request(adminPollSchema, `${path}/${encodeURIComponent(id)}`),
    create: (body: PollCreate) => request(adminPollSchema, path, { method: 'POST', body }),
    update: (id: string, body: PollUpdate) =>
      request(adminPollSchema, `${path}/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
    publish: (id: string) =>
      request(adminPollSchema, `${path}/${encodeURIComponent(id)}/publish`, { method: 'POST' }),
    close: (id: string) =>
      request(adminPollSchema, `${path}/${encodeURIComponent(id)}/close`, { method: 'POST' }),
    remove: (id: string) =>
      request(z.null(), `${path}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  });
  /**
   * Gerir as contas (3.2, 3B.9a): lançar, editar, confirmar (outra pessoa), anular e apagar.
   * As mesmas rotas no painel da plataforma (as contas dela) e no de cada organização (as
   * suas, com a tesouraria e a direção). Nos partidos, `create` e `update` podem responder
   * CONFLICT com os avisos da lei (`path: "law"`); repete-se com `acknowledgeLaw: true`.
   */
  const financeAt = (path: string) => ({
    list: (q: Partial<AdminFinanceListQuery> = {}) =>
      request(adminFinanceEntryPageSchema, path, {
        query: { status: q.status, kind: q.kind, limit: q.limit, cursor: q.cursor },
      }),
    get: (id: string) => request(adminFinanceEntrySchema, `${path}/${encodeURIComponent(id)}`),
    create: (body: FinanceEntryCreate) =>
      request(adminFinanceEntrySchema, path, { method: 'POST', body }),
    update: (id: string, body: FinanceEntryUpdate) =>
      request(adminFinanceEntrySchema, `${path}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body,
      }),
    confirm: (id: string) =>
      request(adminFinanceEntrySchema, `${path}/${encodeURIComponent(id)}/confirm`, {
        method: 'POST',
      }),
    void: (id: string, body: FinanceVoid) =>
      request(adminFinanceEntrySchema, `${path}/${encodeURIComponent(id)}/void`, {
        method: 'POST',
        body,
      }),
    remove: (id: string) =>
      request(z.null(), `${path}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  });
  const consultationsAt = (path: string) => ({
    list: (q: Partial<AdminConsultationListQuery> = {}) =>
      request(adminConsultationPageSchema, path, {
        query: { phase: q.phase, limit: q.limit, cursor: q.cursor },
      }),
    get: (id: string) => request(adminConsultationSchema, `${path}/${encodeURIComponent(id)}`),
    create: (body: ConsultationCreate) =>
      request(adminConsultationSchema, path, { method: 'POST', body }),
    update: (id: string, body: ConsultationUpdate) =>
      request(adminConsultationSchema, `${path}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body,
      }),
    publish: (id: string) =>
      request(adminConsultationSchema, `${path}/${encodeURIComponent(id)}/publish`, {
        method: 'POST',
      }),
    close: (id: string) =>
      request(adminConsultationSchema, `${path}/${encodeURIComponent(id)}/close`, {
        method: 'POST',
      }),
    remove: (id: string) =>
      request(z.null(), `${path}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    /** Relatório (depois de fechar), com os comentários anónimos. Fica na auditoria. */
    report: (id: string) =>
      request(consultationReportSchema, `${path}/${encodeURIComponent(id)}/report`),
  });
  /** Gerir eventos (2.9; 3B.8b): as mesmas rotas no painel da plataforma e no de cada organização. */
  const eventsAt = (path: string) => ({
    list: (q: { status?: EventStatus; cursor?: string; limit?: number } = {}) =>
      request(adminEventPageSchema, path, {
        query: { status: q.status, limit: q.limit, cursor: q.cursor },
      }),
    get: (id: string) => request(adminEventSchema, `${path}/${encodeURIComponent(id)}`),
    create: (body: EventCreate) => request(adminEventSchema, path, { method: 'POST', body }),
    update: (id: string, body: EventUpdate) =>
      request(adminEventSchema, `${path}/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
    publish: (id: string) =>
      request(adminEventSchema, `${path}/${encodeURIComponent(id)}/publish`, { method: 'POST' }),
    cancel: (id: string, body: EventCancel) =>
      request(adminEventSchema, `${path}/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body,
      }),
    remove: (id: string) =>
      request(z.null(), `${path}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    attendees: (id: string, q: { cursor?: string; limit?: number } = {}) =>
      request(eventAttendeePageSchema, `${path}/${encodeURIComponent(id)}/attendees`, {
        query: { limit: q.limit, cursor: q.cursor },
      }),
  });
  /**
   * Conteúdo (propostas, notícias e documentos; requer sessão, editores com MFA), no painel de
   * cada organização (`/console/organizations/:slug/cms/…`, 3B.8c). Edições levam a `version`
   * lida: CONFLICT se mudou.
   */
  const cmsAt = (base: string) => ({
    proposals: {
      list: (q: CmsListQuery<ProposalStatus> = {}) =>
        request(pageSchema(cmsProposalSummarySchema), `${base}/proposals`, { query: cmsQuery(q) }),
      get: (id: string) =>
        request(cmsProposalSchema, `${base}/proposals/${encodeURIComponent(id)}`),
      create: (body: Partial<ProposalCreate> & Pick<ProposalCreate, 'title' | 'sector'>) =>
        request(cmsProposalSchema, `${base}/proposals`, { method: 'POST', body }),
      update: (id: string, body: ProposalUpdate) =>
        request(cmsProposalSchema, `${base}/proposals/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body,
        }),
      transition: (id: string, to: ProposalStatus, version: number) =>
        request(cmsProposalSchema, `${base}/proposals/${encodeURIComponent(id)}/transition`, {
          method: 'POST',
          body: { to, version },
        }),
    },
    posts: {
      list: (q: CmsListQuery<ContentStatus> = {}) =>
        request(pageSchema(cmsPostSummarySchema), `${base}/posts`, { query: cmsQuery(q) }),
      get: (id: string) => request(cmsPostSchema, `${base}/posts/${encodeURIComponent(id)}`),
      create: (body: Partial<PostCreate> & Pick<PostCreate, 'title' | 'category'>) =>
        request(cmsPostSchema, `${base}/posts`, { method: 'POST', body }),
      update: (id: string, body: PostUpdate) =>
        request(cmsPostSchema, `${base}/posts/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body,
        }),
      transition: (id: string, to: ContentStatus, version: number) =>
        request(cmsPostSchema, `${base}/posts/${encodeURIComponent(id)}/transition`, {
          method: 'POST',
          body: { to, version },
        }),
    },
    documents: {
      list: (q: CmsListQuery<ContentStatus> = {}) =>
        request(
          pageSchema(cmsDocumentSummarySchema.extend({ version: z.number().int() })),
          `${base}/documents`,
          {
            query: cmsQuery(q),
          },
        ),
      get: (id: string) => request(cmsDocument, `${base}/documents/${encodeURIComponent(id)}`),
      create: (body: Partial<DocumentCreate> & Pick<DocumentCreate, 'title' | 'category'>) =>
        request(cmsDocument, `${base}/documents`, { method: 'POST', body }),
      update: (id: string, body: DocumentUpdate) =>
        request(cmsDocument, `${base}/documents/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body,
        }),
      /** Carregar o PDF de uma versão (a API verifica o conteúdo e o tamanho). */
      uploadFile: (id: string, version: number, file: Blob, filename: string) => {
        const form = new FormData();
        form.append('file', file, filename);
        return request(
          cmsDocument,
          `${base}/documents/${encodeURIComponent(id)}/versions/${version}/file`,
          { method: 'POST', body: form },
        );
      },
      /**
       * Envio direto (o PDF vai do navegador para o storage): autorização com o
       * tamanho; depois PUT para `url`; depois `completeUpload` com o `uploadId`.
       */
      uploadTicket: (id: string, version: number, sizeBytes: number) =>
        request(
          documentUploadTicketSchema,
          `${base}/documents/${encodeURIComponent(id)}/versions/${version}/upload`,
          { method: 'POST', body: { sizeBytes } },
        ),
      /** Confirmar o envio direto: a API verifica o ficheiro guardado e regista-o. */
      completeUpload: (id: string, version: number, uploadId: string) =>
        request(
          cmsDocument,
          `${base}/documents/${encodeURIComponent(id)}/versions/${version}/upload/complete`,
          { method: 'POST', body: { uploadId } },
        ),
      /** Ligação temporária para descarregar (qualquer estado). */
      fileLink: (id: string, version: number) =>
        request(
          fileLinkSchema,
          `${base}/documents/${encodeURIComponent(id)}/versions/${version}/file`,
        ),
      newVersion: (id: string, version: number, changeNote: string) =>
        request(cmsDocument, `${base}/documents/${encodeURIComponent(id)}/versions`, {
          method: 'POST',
          body: { version, changeNote },
        }),
      transition: (id: string, to: ContentStatus, version: number) =>
        request(cmsDocument, `${base}/documents/${encodeURIComponent(id)}/transition`, {
          method: 'POST',
          body: { to, version },
        }),
    },
  });

  const inOrganization = (slug: string, what: string) =>
    `/console/organizations/${encodeURIComponent(slug)}/${what}`;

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
      /** Comentários (2.4): públicos; com sessão marca os meus. */
      comments: (slug: string, q: { cursor?: string; limit?: number } = {}) =>
        request(commentPageSchema, `/proposals/${encodeURIComponent(slug)}/comments`, {
          query: { cursor: q.cursor, limit: q.limit },
        }),
    },

    /** Sondagens (2.6): públicas; com sessão dizem se já participei e se posso participar. */
    polls: {
      list: (q: Partial<PollListQuery> = {}) =>
        request(pollPageSchema, '/polls', {
          query: {
            phase: q.phase,
            organization: q.organization,
            limit: q.limit,
            cursor: q.cursor,
          },
        }),
      get: (id: string) => request(pollSchema, `/polls/${encodeURIComponent(id)}`),
    },

    /** Consultas (2.7): públicas; com sessão dizem se já participei e se posso participar. */
    consultations: {
      list: (q: Partial<ConsultationListQuery> = {}) =>
        request(consultationPageSchema, '/consultations', {
          query: {
            phase: q.phase,
            proposalId: q.proposalId,
            organization: q.organization,
            limit: q.limit,
            cursor: q.cursor,
          },
        }),
      get: (id: string) => request(consultationSchema, `/consultations/${encodeURIComponent(id)}`),
    },

    /** Ágora (2.8): debates e grupos; com sessão, a minha situação (apoio, seguir, membro). */
    debates: {
      list: (q: Partial<DebateListQuery> = {}) =>
        request(debatePageSchema, '/debates', {
          query: { sort: q.sort, group: q.group, limit: q.limit, cursor: q.cursor },
        }),
      get: (slug: string) => request(debateSchema, `/debates/${encodeURIComponent(slug)}`),
      comments: (slug: string, q: { cursor?: string; limit?: number } = {}) =>
        request(commentPageSchema, `/debates/${encodeURIComponent(slug)}/comments`, {
          query: { cursor: q.cursor, limit: q.limit },
        }),
    },
    groups: {
      list: (q: { cursor?: string; limit?: number } = {}) =>
        request(groupPageSchema, '/groups', { query: { limit: q.limit, cursor: q.cursor } }),
      get: (slug: string) => request(groupSchema, `/groups/${encodeURIComponent(slug)}`),
    },

    /** Agenda (2.9): eventos publicados e cancelados; com sessão, se estou inscrito. */
    events: {
      list: (q: Partial<EventListQuery> = {}) =>
        request(eventPageSchema, '/events', {
          query: {
            when: q.when,
            municipality: q.municipality,
            organization: q.organization,
            limit: q.limit,
            cursor: q.cursor,
          },
        }),
      get: (slug: string) => request(eventSchema, `/events/${encodeURIComponent(slug)}`),
    },

    /** Voluntariado (2.10): oportunidades abertas; com sessão, a minha candidatura. */
    volunteering: {
      list: (q: Partial<OpportunityListQuery> = {}) =>
        request(opportunityPageSchema, '/volunteering/opportunities', {
          query: {
            area: q.area,
            municipality: q.municipality,
            remote: q.remote,
            limit: q.limit,
            cursor: q.cursor,
          },
        }),
      get: (slug: string) =>
        request(opportunitySchema, `/volunteering/opportunities/${encodeURIComponent(slug)}`),
    },

    /** Organizações verificadas (ADR-019): partidos e associações, por ordem alfabética. */
    organizations: {
      list: (q: OrganizationListQuery = {}) =>
        request(organizationListSchema, '/organizations', { query: { kind: q.kind } }),
      get: (slug: string) =>
        request(organizationDetailSchema, `/organizations/${encodeURIComponent(slug)}`),
    },

    /**
     * Painel das organizações (ADR-019, 3B.3): só as organizações onde a pessoa tem papel.
     * A API decide tudo pelo papel na organização (os da plataforma não contam).
     */
    console: {
      organizations: () => request(consoleOrganizationListSchema, '/console/organizations'),
      organization: (slug: string) =>
        request(consoleOrganizationSchema, `/console/organizations/${encodeURIComponent(slug)}`),
      updateProfile: (slug: string, body: OrganizationProfileUpdate) =>
        request(consoleOrganizationSchema, `/console/organizations/${encodeURIComponent(slug)}`, {
          method: 'PATCH',
          body,
        }),
      /** O símbolo (3B.5d): PNG, JPEG ou WebP até 512 KB (a API verifica o conteúdo). */
      symbol: {
        upload: (slug: string, file: Blob, filename: string) => {
          const form = new FormData();
          form.append('file', file, filename);
          return request(
            consoleOrganizationSchema,
            `/console/organizations/${encodeURIComponent(slug)}/symbol`,
            { method: 'POST', body: form },
          );
        },
        remove: (slug: string) =>
          request(
            consoleOrganizationSchema,
            `/console/organizations/${encodeURIComponent(slug)}/symbol`,
            { method: 'DELETE' },
          ),
      },
      team: {
        list: (slug: string) =>
          request(teamListSchema, `/console/organizations/${encodeURIComponent(slug)}/team`),
        add: (slug: string, body: TeamAdd) =>
          request(teamMemberSchema, `/console/organizations/${encodeURIComponent(slug)}/team`, {
            method: 'POST',
            body,
          }),
        remove: (slug: string, grantId: string) =>
          request(
            z.null(),
            `/console/organizations/${encodeURIComponent(slug)}/team/${encodeURIComponent(grantId)}`,
            { method: 'DELETE' },
          ),
      },
      /** Filiados e simpatizantes (3B.6a, member:manage na organização). */
      members: {
        list: (slug: string, q: ConsoleMemberListQuery = {}) =>
          request(
            consoleMemberPageSchema,
            `/console/organizations/${encodeURIComponent(slug)}/members`,
            {
              query: { status: q.status, kind: q.kind, limit: q.limit, cursor: q.cursor },
            },
          ),
        decide: (slug: string, userId: string, body: MembershipDecision) =>
          request(
            consoleMemberSchema,
            `/console/organizations/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}/decision`,
            { method: 'POST', body },
          ),
      },
      /** Sondagens da organização (3B.7, poll:manage nela: a direção e os editores). */
      polls: (slug: string) => pollsAt(inOrganization(slug, 'polls')),
      /** Consultas da organização (3B.7, consultation:manage nela). */
      consultations: (slug: string) => consultationsAt(inOrganization(slug, 'consultations')),
      /** Eventos da organização (3B.8b, event:manage nela: a direção e os editores). */
      events: (slug: string) => eventsAt(inOrganization(slug, 'events')),
      /**
       * Conteúdo da organização (3B.8c): a direção e os editores escrevem e publicam; os
       * filiados escrevem propostas e enviam-nas para revisão.
       */
      cms: (slug: string) => cmsAt(inOrganization(slug, 'cms')),
      /** As contas da organização (3B.9a, finance:manage nela: a tesouraria e a direção). */
      finance: (slug: string) => financeAt(inOrganization(slug, 'finance/entries')),
    },

    /** Território (3.3): ilhas, concelhos e núcleos publicados. */
    territorySummary: () => request(territorySummarySchema, '/territory/summary'),
    chapters: {
      list: (q: ChapterListQuery = {}) =>
        request(chapterListSchema, '/territory/chapters', {
          query: { region: q.region, municipality: q.municipality },
        }),
      get: (slug: string) =>
        request(chapterDetailSchema, `/territory/chapters/${encodeURIComponent(slug)}`),
    },
    /** Diáspora (3.3): comunidades publicadas por país. */
    communities: {
      list: (q: CommunityListQuery = {}) =>
        request(communityListSchema, '/diaspora/communities', { query: { country: q.country } }),
      get: (slug: string) =>
        request(communitySchema, `/diaspora/communities/${encodeURIComponent(slug)}`),
    },

    /** Transparência (3.2): entradas confirmadas e o resumo de um ano. */
    /**
     * Transparência (3.2): as contas confirmadas de uma organização (`organization`) ou, sem
     * ela, as da plataforma REPÚBLICA (3B.9a).
     */
    finance: {
      list: (q: Partial<FinanceListQuery> = {}) =>
        request(financeEntryPageSchema, '/finance/entries', {
          query: {
            organization: q.organization,
            kind: q.kind,
            year: q.year,
            limit: q.limit,
            cursor: q.cursor,
          },
        }),
      summary: (q: { organization?: string | undefined; year?: number | undefined } = {}) =>
        request(financeSummarySchema, '/finance/summary', {
          query: { organization: q.organization, year: q.year },
        }),
    },

    /** Observatório (3.1): indicadores publicados, sempre com fonte e metodologia. */
    indicators: {
      list: (q: IndicatorListQuery = {}) =>
        request(indicatorListSchema, '/indicators', { query: { theme: q.theme } }),
      get: (slug: string) => request(indicatorSchema, `/indicators/${encodeURIComponent(slug)}`),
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
      /** Preferências: só os campos enviados (vence a alteração mais recente). */
      updatePreferences: (body: UpdatePreferences) =>
        request(preferencesSchema, '/me/preferences', { method: 'PATCH', body }),
      /** Notificações (2.5): as minhas, por ler, marcar como lidas e preferências. */
      notifications: {
        list: (q: { cursor?: string; limit?: number; unread?: boolean } = {}) =>
          request(notificationPageSchema, '/me/notifications', {
            query: {
              cursor: q.cursor,
              limit: q.limit,
              unread: q.unread === undefined ? undefined : String(q.unread),
            },
          }),
        unreadCount: () => request(unreadCountSchema, '/me/notifications/unread-count'),
        markRead: (body: MarkRead) =>
          request(z.null(), '/me/notifications/read', { method: 'POST', body }),
        preferences: () => request(notificationPreferencesSchema, '/me/notification-preferences'),
        updatePreferences: (body: UpdateNotificationPreferences) =>
          request(notificationPreferencesSchema, '/me/notification-preferences', {
            method: 'PUT',
            body,
          }),
      },
      /** Comentar, apagar os meus e denunciar (2.4). */
      comments: {
        create: (body: CreateComment) =>
          request(commentSchema, '/me/comments', { method: 'POST', body }),
        remove: (id: string) =>
          request(z.null(), `/me/comments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        report: (body: CreateReport) =>
          request(reportReceivedSchema, '/me/reports', { method: 'POST', body }),
      },
      /** Apoios (nível 1 de voto, 2.3): só a contagem é pública. */
      /** Responder a uma sondagem (uma vez; CONFLICT `already_answered` ou `closed`). */
      polls: {
        answer: (id: string, optionIds: string[]) =>
          request(pollSchema, `/me/polls/${encodeURIComponent(id)}/answer`, {
            method: 'POST',
            body: { optionIds },
          }),
      },
      /** Responder a uma consulta (uma vez; CONFLICT `already_answered` ou `closed`). */
      consultations: {
        answer: (id: string, answers: ConsultationAnswer['answers']) =>
          request(consultationSchema, `/me/consultations/${encodeURIComponent(id)}/answer`, {
            method: 'POST',
            body: { answers },
          }),
      },
      /** Ágora (2.8): abrir e apagar debates, apoiar, seguir; criar, entrar e sair de grupos. */
      debates: {
        create: (body: DebateCreate) =>
          request(debateSchema, '/me/debates', { method: 'POST', body }),
        remove: (id: string) =>
          request(z.null(), `/me/debates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        endorse: (id: string) =>
          request(endorsementStateSchema, `/me/endorsements/debates/${encodeURIComponent(id)}`, {
            method: 'PUT',
          }),
        withdraw: (id: string) =>
          request(endorsementStateSchema, `/me/endorsements/debates/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          }),
        follow: (id: string) =>
          request(followStateSchema, `/me/follows/debates/${encodeURIComponent(id)}`, {
            method: 'PUT',
          }),
        unfollow: (id: string) =>
          request(followStateSchema, `/me/follows/debates/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          }),
      },
      /** Voluntariado (2.10): o meu perfil, sugestões e candidaturas. */
      volunteer: {
        get: () => request(myVolunteerSchema, '/me/volunteer'),
        save: (body: VolunteerProfileInput) =>
          request(myVolunteerSchema, '/me/volunteer', { method: 'PUT', body }),
        remove: () => request(z.null(), '/me/volunteer', { method: 'DELETE' }),
        matches: () => request(opportunityMatchListSchema, '/me/volunteer/matches'),
        applications: () => request(myApplicationListSchema, '/me/volunteer/applications'),
        apply: (body: ApplicationCreate) =>
          request(myApplicationSchema, '/me/volunteer/applications', { method: 'POST', body }),
        withdraw: (opportunityId: string) =>
          request(z.null(), `/me/volunteer/applications/${encodeURIComponent(opportunityId)}`, {
            method: 'DELETE',
          }),
      },
      /** Agenda (2.9): os meus eventos, inscrever-me e cancelar a inscrição. */
      events: {
        list: (q: { when?: 'upcoming' | 'past'; cursor?: string; limit?: number } = {}) =>
          request(eventPageSchema, '/me/events', {
            query: { when: q.when, limit: q.limit, cursor: q.cursor },
          }),
        register: (id: string) =>
          request(eventRegistrationSchema, `/me/events/${encodeURIComponent(id)}/registration`, {
            method: 'PUT',
          }),
        unregister: (id: string) =>
          request(eventRegistrationSchema, `/me/events/${encodeURIComponent(id)}/registration`, {
            method: 'DELETE',
          }),
      },
      groups: {
        create: (body: GroupCreate) => request(groupSchema, '/me/groups', { method: 'POST', body }),
        join: (id: string) =>
          request(groupSchema, `/me/groups/${encodeURIComponent(id)}/membership`, {
            method: 'PUT',
          }),
        leave: (id: string) =>
          request(groupSchema, `/me/groups/${encodeURIComponent(id)}/membership`, {
            method: 'DELETE',
          }),
      },
      endorsements: {
        get: (proposalId: string) =>
          request(
            endorsementStateSchema,
            `/me/endorsements/proposals/${encodeURIComponent(proposalId)}`,
          ),
        endorse: (proposalId: string) =>
          request(
            endorsementStateSchema,
            `/me/endorsements/proposals/${encodeURIComponent(proposalId)}`,
            {
              method: 'PUT',
            },
          ),
        withdraw: (proposalId: string) =>
          request(
            endorsementStateSchema,
            `/me/endorsements/proposals/${encodeURIComponent(proposalId)}`,
            {
              method: 'DELETE',
            },
          ),
      },
      /** As minhas organizações (filiado ou simpatizante), ADR-019. */
      organizations: () => request(myOrganizationsSchema, '/me/organizations'),
      /** A minha ligação a uma organização: seguir (simpatizante) ou pedir a filiação (3B.6). */
      organizationLink: {
        get: (slug: string) =>
          request(myOrganizationLinkSchema, `/me/organizations/${encodeURIComponent(slug)}/link`),
        follow: (slug: string) =>
          request(organizationLinkSchema, `/me/organizations/${encodeURIComponent(slug)}/follow`, {
            method: 'PUT',
            body: { consentData: true },
          }),
        unfollow: (slug: string) =>
          request(z.null(), `/me/organizations/${encodeURIComponent(slug)}/follow`, {
            method: 'DELETE',
          }),
        requestFiliation: (slug: string, body: FiliationRequest) =>
          request(
            organizationLinkSchema,
            `/me/organizations/${encodeURIComponent(slug)}/filiation`,
            {
              method: 'POST',
              body,
            },
          ),
        cancelFiliation: (slug: string) =>
          request(z.null(), `/me/organizations/${encodeURIComponent(slug)}/filiation`, {
            method: 'DELETE',
          }),
      },
      /**
       * Registar uma organização (3B.4): primeiro o comprovativo (envio direto do PDF para o
       * armazenamento privado), depois o pedido com o `uploadId`.
       */
      organizationRequests: {
        proofUpload: (sizeBytes: number) =>
          request(documentUploadTicketSchema, '/me/organization-requests/proof', {
            method: 'POST',
            body: { sizeBytes },
          }),
        create: (body: OrganizationRequest) =>
          request(organizationRequestResultSchema, '/me/organization-requests', {
            method: 'POST',
            body,
          }),
      },
      /** Ser membro (2.2): pedir, ver o estado, cancelar e o acolhimento. */
      membership: {
        get: () => request(myMembershipSchema, '/me/membership'),
        request: (body: MembershipRequest) =>
          request(membershipSchema, '/me/membership', { method: 'POST', body }),
        cancel: () => request(z.null(), '/me/membership', { method: 'DELETE' }),
        completeStep: (step: OnboardingStep) =>
          request(membershipSchema, '/me/membership/onboarding', {
            method: 'PATCH',
            body: { step },
          }),
      },
      /** Itens guardados (conjunto: guardar e retirar são idempotentes). */
      saved: {
        list: () => request(z.object({ data: z.array(savedItemSchema) }), '/me/saved'),
        save: (targetType: SavedTargetType, targetId: string) =>
          request(savedItemSchema, `/me/saved/${targetType}/${encodeURIComponent(targetId)}`, {
            method: 'PUT',
          }),
        remove: (targetType: SavedTargetType, targetId: string) =>
          request(z.null(), `/me/saved/${targetType}/${encodeURIComponent(targetId)}`, {
            method: 'DELETE',
          }),
      },
    },

    /** Alterações desde o cursor (pull incremental, docs/synchronization.md). */
    sync: {
      changes: (since?: string) =>
        request(syncChangesSchema, '/sync/changes', { query: { since } }),
    },

    /** Registo público (ADR-016): resposta sempre igual, exista ou não a conta. */
    auth: {
      register: (body: Register) =>
        request(registerResponseSchema, '/auth/register', { method: 'POST', body }),
      /** Recuperar a password (o email sai da API, com uma ligação de uso único). */
      passwordReset: (body: PasswordReset) =>
        request(registerResponseSchema, '/auth/password-reset', { method: 'POST', body }),
      /** Entrar com Google (ADR-017): só a partir do servidor da web. */
      google: (body: GoogleSignIn) =>
        request(googleAuthResponseSchema, '/auth/google', { method: 'POST', body }),
      googleSignUp: (body: GoogleSignUp) =>
        request(googleAuthResponseSchema, '/auth/google/complete', { method: 'POST', body }),
    },

    /** Feature flags para quem pede (com ou sem sessão), docs/feature-flags.md. */
    flags: (platform?: Platform) => request(flagsResponseSchema, '/flags', { query: { platform } }),

    /** Gestão (permissão feature_flag:manage). */
    admin: {
      /** Organizações e pedidos (3B.4): organization:verify; nunca pessoas. */
      organizations: {
        list: (q: AdminOrganizationListQuery = {}) =>
          request(adminOrganizationListSchema, '/admin/organizations', {
            query: { status: q.status, kind: q.kind },
          }),
        get: (slug: string) =>
          request(adminOrganizationSchema, `/admin/organizations/${encodeURIComponent(slug)}`),
        proof: (slug: string) =>
          request(fileLinkSchema, `/admin/organizations/${encodeURIComponent(slug)}/proof`),
        decide: (slug: string, body: OrganizationDecision) =>
          request(
            adminOrganizationSchema,
            `/admin/organizations/${encodeURIComponent(slug)}/decision`,
            { method: 'POST', body },
          ),
      },
      /** Moderação humana (2.4): comment:moderate; suspender exige user:manage. */
      moderation: {
        list: (q: { view?: 'reported' | 'hidden'; cursor?: string; limit?: number } = {}) =>
          request(moderationPageSchema, '/admin/moderation/comments', {
            query: { view: q.view, cursor: q.cursor, limit: q.limit },
          }),
        hide: (id: string, category: ReportCategory) =>
          request(
            moderationItemSchema,
            `/admin/moderation/comments/${encodeURIComponent(id)}/hide`,
            {
              method: 'POST',
              body: { category },
            },
          ),
        restore: (id: string) =>
          request(
            moderationItemSchema,
            `/admin/moderation/comments/${encodeURIComponent(id)}/restore`,
            { method: 'POST' },
          ),
        dismiss: (id: string) =>
          request(
            moderationItemSchema,
            `/admin/moderation/comments/${encodeURIComponent(id)}/dismiss`,
            { method: 'POST' },
          ),
      },
      /** Voluntariado (2.10): oportunidades do meu território (volunteer:manage). */
      volunteering: {
        list: (q: { status?: VolunteerOpportunityStatus; cursor?: string; limit?: number } = {}) =>
          request(adminOpportunityPageSchema, '/admin/volunteering/opportunities', {
            query: { status: q.status, limit: q.limit, cursor: q.cursor },
          }),
        get: (id: string) =>
          request(
            adminOpportunitySchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}`,
          ),
        create: (body: OpportunityCreate) =>
          request(adminOpportunitySchema, '/admin/volunteering/opportunities', {
            method: 'POST',
            body,
          }),
        update: (id: string, body: OpportunityUpdate) =>
          request(
            adminOpportunitySchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}`,
            { method: 'PATCH', body },
          ),
        open: (id: string) =>
          request(
            adminOpportunitySchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}/open`,
            { method: 'POST' },
          ),
        close: (id: string) =>
          request(
            adminOpportunitySchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}/close`,
            { method: 'POST' },
          ),
        remove: (id: string) =>
          request(z.null(), `/admin/volunteering/opportunities/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          }),
        applications: (id: string) =>
          request(
            adminApplicationListSchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}/applications`,
          ),
        decide: (applicationId: string, action: 'accept' | 'decline') =>
          request(
            z.null(),
            `/admin/volunteering/applications/${encodeURIComponent(applicationId)}/${action}`,
            { method: 'POST' },
          ),
        notifyMatches: (id: string) =>
          request(
            notifyMatchesResultSchema,
            `/admin/volunteering/opportunities/${encodeURIComponent(id)}/notify-matches`,
            { method: 'POST' },
          ),
      },
      /** Agenda (2.9): os eventos da plataforma (event:manage). */
      events: eventsAt('/admin/events'),
      /** Território (3.3): núcleos no meu território; comunidades (equipa nacional). */
      chapters: {
        list: (q: { status?: TerritoryUnitStatus } = {}) =>
          request(adminChapterListSchema, '/admin/territory/chapters', {
            query: { status: q.status },
          }),
        get: (id: string) =>
          request(adminChapterSchema, `/admin/territory/chapters/${encodeURIComponent(id)}`),
        create: (body: ChapterCreate) =>
          request(adminChapterSchema, '/admin/territory/chapters', { method: 'POST', body }),
        update: (id: string, body: ChapterUpdate) =>
          request(adminChapterSchema, `/admin/territory/chapters/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body,
          }),
        publish: (id: string) =>
          request(
            adminChapterSchema,
            `/admin/territory/chapters/${encodeURIComponent(id)}/publish`,
            { method: 'POST' },
          ),
        archive: (id: string) =>
          request(
            adminChapterSchema,
            `/admin/territory/chapters/${encodeURIComponent(id)}/archive`,
            { method: 'POST' },
          ),
        remove: (id: string) =>
          request(z.null(), `/admin/territory/chapters/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          }),
      },
      communities: {
        list: (q: { status?: TerritoryUnitStatus } = {}) =>
          request(adminCommunityListSchema, '/admin/diaspora/communities', {
            query: { status: q.status },
          }),
        get: (id: string) =>
          request(adminCommunitySchema, `/admin/diaspora/communities/${encodeURIComponent(id)}`),
        create: (body: CommunityCreate) =>
          request(adminCommunitySchema, '/admin/diaspora/communities', { method: 'POST', body }),
        update: (id: string, body: CommunityUpdate) =>
          request(adminCommunitySchema, `/admin/diaspora/communities/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body,
          }),
        publish: (id: string) =>
          request(
            adminCommunitySchema,
            `/admin/diaspora/communities/${encodeURIComponent(id)}/publish`,
            { method: 'POST' },
          ),
        archive: (id: string) =>
          request(
            adminCommunitySchema,
            `/admin/diaspora/communities/${encodeURIComponent(id)}/archive`,
            { method: 'POST' },
          ),
      },
      /** As contas da plataforma (3.2, 3B.9a): a tesouraria lança, outra pessoa confirma. */
      finance: financeAt('/admin/finance/entries'),
      /** Observatório (3.1): editores e analistas (data:manage). */
      indicators: {
        list: (q: AdminIndicatorListQuery = {}) =>
          request(adminIndicatorListSchema, '/admin/indicators', {
            query: { status: q.status, theme: q.theme },
          }),
        get: (id: string) =>
          request(adminIndicatorSchema, `/admin/indicators/${encodeURIComponent(id)}`),
        create: (body: IndicatorCreate) =>
          request(adminIndicatorSchema, '/admin/indicators', { method: 'POST', body }),
        update: (id: string, body: IndicatorUpdate) =>
          request(adminIndicatorSchema, `/admin/indicators/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body,
          }),
        putValues: (id: string, body: IndicatorValuesPut) =>
          request(adminIndicatorSchema, `/admin/indicators/${encodeURIComponent(id)}/values`, {
            method: 'PUT',
            body,
          }),
        publish: (id: string) =>
          request(adminIndicatorSchema, `/admin/indicators/${encodeURIComponent(id)}/publish`, {
            method: 'POST',
          }),
        archive: (id: string) =>
          request(adminIndicatorSchema, `/admin/indicators/${encodeURIComponent(id)}/archive`, {
            method: 'POST',
          }),
        remove: (id: string) =>
          request(z.null(), `/admin/indicators/${encodeURIComponent(id)}`, { method: 'DELETE' }),
      },
      /** Moderação da Ágora (2.8): debates e grupos (comment:moderate). */
      agora: {
        debates: (q: { view?: 'reported' | 'hidden'; cursor?: string; limit?: number } = {}) =>
          request(debateModerationPageSchema, '/admin/moderation/debates', {
            query: { view: q.view, cursor: q.cursor, limit: q.limit },
          }),
        groups: (q: { view?: 'reported' | 'hidden'; cursor?: string; limit?: number } = {}) =>
          request(groupModerationPageSchema, '/admin/moderation/groups', {
            query: { view: q.view, cursor: q.cursor, limit: q.limit },
          }),
        decideDebate: (
          id: string,
          action: 'hide' | 'restore' | 'dismiss',
          category?: ReportCategory,
        ) =>
          request(
            debateModerationItemSchema,
            `/admin/moderation/debates/${encodeURIComponent(id)}/${action}`,
            { method: 'POST', ...(action === 'hide' && { body: { category } }) },
          ),
        decideGroup: (
          id: string,
          action: 'hide' | 'restore' | 'dismiss',
          category?: ReportCategory,
        ) =>
          request(
            groupModerationItemSchema,
            `/admin/moderation/groups/${encodeURIComponent(id)}/${action}`,
            { method: 'POST', ...(action === 'hide' && { body: { category } }) },
          ),
      },
      users: {
        suspend: (userId: string, reason: string) =>
          request(z.null(), `/admin/users/${encodeURIComponent(userId)}/suspend`, {
            method: 'POST',
            body: { reason },
          }),
        reactivate: (userId: string) =>
          request(z.null(), `/admin/users/${encodeURIComponent(userId)}/reactivate`, {
            method: 'POST',
          }),
      },
      /** Sondagens da plataforma (poll:manage): só rascunhos se editam ou apagam. */
      polls: pollsAt('/admin/polls'),
      /** Consultas da plataforma (consultation:manage): só rascunhos se editam ou apagam. */
      consultations: consultationsAt('/admin/consultations'),
      flags: {
        list: () => request(z.object({ data: z.array(adminFlagSchema) }), '/admin/flags'),
        update: (key: string, body: UpdateFlag) =>
          request(adminFlagSchema, `/admin/flags/${encodeURIComponent(key)}`, {
            method: 'PATCH',
            body,
          }),
      },
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * O símbolo de uma organização verificada (3B.5d), em cache para sempre com a versão certa (um
 * símbolo novo tem outra versão). Usado diretamente em `<img>`.
 */
export function organizationSymbolUrl(baseUrl: string, slug: string, version: string): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/organizations/${encodeURIComponent(slug)}/symbol?v=${encodeURIComponent(version)}`;
}

/**
 * Endereço público para descarregar o PDF de um documento publicado (a API
 * redireciona para uma ligação temporária). Usado diretamente em links.
 */
export function documentFileUrl(
  baseUrl: string,
  slug: string,
  version: number,
  locale?: string,
): string {
  const q = locale ? `?locale=${encodeURIComponent(locale)}` : '';
  return `${baseUrl.replace(/\/$/, '')}/api/v1/documents/${encodeURIComponent(slug)}/versions/${version}/file${q}`;
}

/**
 * Endereço público do ficheiro de calendário (.ics) de um evento, com lembretes: abre-se
 * diretamente ("adicionar ao calendário").
 */
export function eventCalendarUrl(baseUrl: string, slug: string): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/events/${encodeURIComponent(slug)}/calendar.ics`;
}

/** As contas de uma organização no endereço (3B.9a); sem ela, as da plataforma. */
const ofOrganization = (organization: string | undefined) =>
  organization ? `&organization=${encodeURIComponent(organization)}` : '';

/** Entradas de um ano em CSV (Transparência, 3.2). */
export function financeCsvUrl(baseUrl: string, year: number, organization?: string): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/finance/entries.csv?year=${year}${ofOrganization(organization)}`;
}

/** Histórico de um indicador em CSV (ligação direta: cada linha leva a fonte). */
export function indicatorCsvUrl(baseUrl: string, slug: string): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/indicators/${encodeURIComponent(slug)}/values.csv`;
}

/** Relatório de um ano da Transparência em PDF (ADR-018), no idioma de quem lê. */
export function financeReportUrl(
  baseUrl: string,
  year: number,
  locale: string,
  organization?: string,
): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/finance/report.pdf?year=${year}&locale=${encodeURIComponent(locale)}${ofOrganization(organization)}`;
}

/** Relatório de um indicador do Observatório em PDF (ADR-018), no idioma de quem lê. */
export function indicatorReportUrl(baseUrl: string, slug: string, locale: string): string {
  return `${baseUrl.replace(/\/$/, '')}/api/v1/indicators/${encodeURIComponent(slug)}/report.pdf?locale=${encodeURIComponent(locale)}`;
}

/** Filtros das listas do CMS. */
export interface CmsListQuery<S extends string> {
  status?: S | undefined;
  mine?: boolean | undefined;
  locale?: string | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
}
