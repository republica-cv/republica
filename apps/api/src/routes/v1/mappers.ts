import type { Prisma } from '@republica/database';
import {
  PUBLIC_PROPOSAL_STATUSES,
  type DocumentDetail,
  type DocumentSummary,
  type Locale,
  type PostDetail,
  type PostSummary,
  type ProposalDetail,
  type ProposalSummary,
} from '@republica/validation';

/**
 * Seleções Prisma e conversão para os contratos de @republica/validation.
 * Só campos públicos saem da API: nunca ids de autores, flags internas ou dados pessoais.
 */

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const authorSelect = { select: { profile: { select: { displayName: true } } } } as const;
const authorName = (author: { profile: { displayName: string | null } | null }) =>
  author.profile?.displayName ?? null;
/** A organização dona (3B.8c): só o slug e o nome. */
const ownerSelect = { select: { slug: true, name: true } } as const;

/**
 * Filtro comum de conteúdo publicado: só o das organizações verificadas (3B.8c; as suspensas e
 * as arquivadas não aparecem). Quem o vê decide-se à parte (públicos, ou internos, 3B.8d).
 */
const publishedContentWhere = (locale: Locale) =>
  ({
    locale,
    deletedAt: null,
    publishedAt: { not: null },
    organization: { status: 'verified' },
  }) as const;

/** O mesmo, só o público (o que qualquer pessoa vê, sem sessão). */
export const publicContentWhere = (locale: Locale) =>
  ({ ...publishedContentWhere(locale), visibility: 'public' }) as const;

/** Com `organization`, só o dessa organização (verificada). */
export const ofOrganization = (slug: string | undefined) =>
  slug ? { organization: { status: 'verified' as const, slug } } : {};

export const publicProposalWhere = (locale: Locale) => ({
  ...publicContentWhere(locale),
  status: { in: [...PUBLIC_PROPOSAL_STATUSES] },
});

export const publicPublishedWhere = (locale: Locale) => ({
  ...publicContentWhere(locale),
  status: 'published' as const,
});

/** Notícias e documentos publicados, de qualquer visibilidade (junta-se `contentVisibleTo`). */
export const publishedWhere = (locale: Locale) => ({
  ...publishedContentWhere(locale),
  status: 'published' as const,
});

export const newestFirst = [{ publishedAt: 'desc' }, { id: 'desc' }] as const;

// ───────────────────────── Propostas ─────────────────────────

export const proposalSummarySelect = {
  id: true,
  slug: true,
  locale: true,
  title: true,
  summary: true,
  sector: true,
  priority: true,
  status: true,
  estimatedCost: true,
  currency: true,
  timelineMonths: true,
  publishedAt: true,
  isDemo: true,
  municipality: { select: { id: true, slug: true, name: true } },
  // Só a contagem de apoios é pública (quem apoiou não sai daqui).
  _count: { select: { endorsements: true } },
  organization: ownerSelect,
} as const satisfies Prisma.ProposalSelect;

export const proposalDetailSelect = {
  ...proposalSummarySelect,
  problem: true,
  diagnosis: true,
  objective: true,
  solution: true,
  beneficiaries: true,
  fundingSource: true,
  indicators: true,
  sources: true,
  version: true,
  updatedAt: true,
  author: authorSelect,
} as const satisfies Prisma.ProposalSelect;

type ProposalSummaryRow = Prisma.ProposalGetPayload<{ select: typeof proposalSummarySelect }>;
type ProposalDetailRow = Prisma.ProposalGetPayload<{ select: typeof proposalDetailSelect }>;

export function toProposalSummary(p: ProposalSummaryRow): ProposalSummary {
  return {
    id: p.id,
    slug: p.slug,
    locale: p.locale as Locale,
    title: p.title,
    summary: p.summary,
    sector: p.sector,
    priority: p.priority,
    status: p.status,
    municipality: p.municipality,
    estimatedCost: p.estimatedCost?.toFixed(2) ?? null,
    currency: p.currency,
    timelineMonths: p.timelineMonths,
    publishedAt: iso(p.publishedAt),
    isDemo: p.isDemo,
    supportCount: p._count.endorsements,
    organization: p.organization,
  };
}

export function toProposalDetail(p: ProposalDetailRow): ProposalDetail {
  return {
    ...toProposalSummary(p),
    problem: p.problem,
    diagnosis: p.diagnosis,
    objective: p.objective,
    solution: p.solution,
    beneficiaries: p.beneficiaries,
    fundingSource: p.fundingSource,
    // JSON validado pela serialização da resposta (schema Zod) antes de sair.
    indicators: p.indicators as ProposalDetail['indicators'],
    sources: p.sources as ProposalDetail['sources'],
    version: p.version,
    updatedAt: p.updatedAt.toISOString(),
    author: { displayName: authorName(p.author) },
  };
}

// ───────────────────────── Notícias ─────────────────────────

export const postSummarySelect = {
  id: true,
  slug: true,
  locale: true,
  type: true,
  title: true,
  excerpt: true,
  category: true,
  coverImageAlt: true,
  publishedAt: true,
  isDemo: true,
  organization: ownerSelect,
  visibility: true,
  audience: true,
} as const satisfies Prisma.PostSelect;

export const postDetailSelect = {
  ...postSummarySelect,
  body: true,
  updatedAt: true,
  author: authorSelect,
} as const satisfies Prisma.PostSelect;

type PostSummaryRow = Prisma.PostGetPayload<{ select: typeof postSummarySelect }>;
type PostDetailRow = Prisma.PostGetPayload<{ select: typeof postDetailSelect }>;

export function toPostSummary(p: PostSummaryRow): PostSummary {
  return { ...p, locale: p.locale as Locale, publishedAt: iso(p.publishedAt) };
}

export function toPostDetail(p: PostDetailRow): PostDetail {
  return {
    ...toPostSummary(p),
    body: p.body,
    updatedAt: p.updatedAt.toISOString(),
    author: { displayName: authorName(p.author) },
  };
}

// ───────────────────────── Documentos ─────────────────────────

export const documentSummarySelect = {
  id: true,
  slug: true,
  locale: true,
  title: true,
  description: true,
  category: true,
  tags: true,
  currentVersion: true,
  publishedAt: true,
  isDemo: true,
  organization: ownerSelect,
  visibility: true,
  audience: true,
} as const satisfies Prisma.DocumentSelect;

export const documentDetailSelect = {
  ...documentSummarySelect,
  updatedAt: true,
  author: authorSelect,
  versions: {
    select: {
      version: true,
      changeNote: true,
      fileKey: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { version: 'desc' },
  },
} as const satisfies Prisma.DocumentSelect;

type DocumentSummaryRow = Prisma.DocumentGetPayload<{ select: typeof documentSummarySelect }>;
type DocumentDetailRow = Prisma.DocumentGetPayload<{ select: typeof documentDetailSelect }>;

export function toDocumentSummary(d: DocumentSummaryRow): DocumentSummary {
  return { ...d, locale: d.locale as Locale, publishedAt: iso(d.publishedAt) };
}

export function toDocumentDetail(d: DocumentDetailRow): DocumentDetail {
  return {
    ...toDocumentSummary(d),
    updatedAt: d.updatedAt.toISOString(),
    author: { displayName: authorName(d.author) },
    versions: d.versions.map((v) => ({
      version: v.version,
      changeNote: v.changeNote,
      // A chave interna do Storage não sai; o download terá rota própria com URL assinado.
      hasFile: v.fileKey !== null,
      mimeType: v.mimeType,
      sizeBytes: v.sizeBytes === null ? null : Number(v.sizeBytes),
      createdAt: v.createdAt.toISOString(),
    })),
  };
}
