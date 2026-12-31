import { authorize, type Permission, type Principal } from '@republica/auth';
import type { Database, Prisma } from '@republica/database';
import type { PollAudience } from '@republica/validation';
import { ApiHttpError, type ErrorDetail } from './errors.ts';

/**
 * Dono de uma sondagem ou consulta (ADR-019, 3B.7): a plataforma (`organizationId` null) ou
 * uma organização. As da plataforma são abertas a qualquer conta e públicas; as de uma
 * organização escolhem quem responde (filiados, filiados e simpatizantes, ou qualquer conta)
 * e quem as vê (públicas, ou só quem pode responder).
 */
export interface Owner {
  organizationId: string | null;
  /** Estado da organização (a plataforma conta como verificada): só as verificadas mudam. */
  status: string;
}

export const PLATFORM: Owner = { organizationId: null, status: 'verified' };

/**
 * A organização, no painel dela, se a pessoa tiver `permission` nela. Sem papel nenhum na
 * organização: 404 (não se revela nada); com papel mas sem o segundo fator: MFA_REQUIRED.
 */
export async function managedOwner(
  db: Database,
  p: Principal,
  slug: string,
  permission: Permission,
): Promise<Owner> {
  const org = await db.organization.findUnique({
    where: { slug },
    select: { id: true, status: true },
  });
  if (!org) throw new ApiHttpError('NOT_FOUND');
  const result = authorize(p, permission, { organizationId: org.id });
  if (!result.allowed) {
    if (p.roles.some((g) => g.scopeOrganizationId === org.id)) {
      throw new ApiHttpError(result.reason);
    }
    throw new ApiHttpError('NOT_FOUND');
  }
  return { organizationId: org.id, status: org.status };
}

/** Só as organizações verificadas aceitam mudanças (suspensa ou arquivada: só leitura). */
export function ensureWritable(owner: Owner) {
  if (owner.status !== 'verified') {
    throw new ApiHttpError('CONFLICT', [{ path: 'organization', issue: owner.status }]);
  }
}

/** As da plataforma: para qualquer conta e públicas. Devolve o que não bate certo. */
export function platformIssues(
  owner: Owner,
  v: { audience: PollAudience; visibility: string },
): ErrorDetail[] {
  if (owner.organizationId !== null) return [];
  return [
    ...(v.audience !== 'everyone' ? [{ path: 'body.audience', issue: 'platform' }] : []),
    ...(v.visibility !== 'public' ? [{ path: 'body.visibility', issue: 'platform' }] : []),
  ];
}

/** Só as da plataforma e as das organizações verificadas se mostram ao público. */
export const ownerVisibleWhere = {
  OR: [{ organizationId: null }, { organization: { status: 'verified' } }],
} as const satisfies Prisma.PollWhereInput & Prisma.ConsultationWhereInput;

/** Uma organização verificada pelo slug (as outras não existem para o público). */
export async function verifiedOrganization(db: Database, slug: string) {
  const org = await db.organization.findFirst({
    where: { slug, status: 'verified' },
    select: { id: true },
  });
  if (!org) throw new ApiHttpError('NOT_FOUND');
  return org;
}

/** A ligação de quem pede a uma organização (filiado ou simpatizante), com o território. */
export interface Link {
  kind: 'member' | 'supporter';
  status: string;
  municipalityId: string | null;
  regionId: string | null;
  diasporaCountry: string | null;
}

/** As ligações de uma pessoa às organizações pedidas (uma só consulta à BD). */
export async function linksOf(
  db: Database,
  userId: string,
  organizationIds: readonly (string | null)[],
): Promise<Map<string, Link>> {
  const ids = [...new Set(organizationIds.filter((id): id is string => id !== null))];
  if (ids.length === 0) return new Map();
  const rows = await db.organizationMember.findMany({
    where: { userId, organizationId: { in: ids } },
    select: {
      organizationId: true,
      kind: true,
      status: true,
      municipalityId: true,
      diasporaCountry: true,
      municipality: { select: { regionId: true } },
    },
  });
  return new Map(
    rows.map((r) => [
      r.organizationId,
      {
        kind: r.kind,
        status: r.status,
        municipalityId: r.municipalityId,
        regionId: r.municipality?.regionId ?? null,
        diasporaCountry: r.diasporaCountry,
      },
    ]),
  );
}

/**
 * Os públicos em que uma conta está: qualquer conta; com a ligação aprovada, também os
 * simpatizantes; com a filiação aprovada, também os filiados. Sem sessão: nenhum.
 */
export function audiencesFor(principal: Principal | null, link: Link | undefined): PollAudience[] {
  if (!principal) return [];
  const audiences: PollAudience[] = ['everyone'];
  if (link?.status === 'approved') {
    audiences.push('supporters');
    if (link.kind === 'member') audiences.push('members');
  }
  return audiences;
}

/** Só se mostram as públicas e as internas de que quem pede faz parte. */
export const visibleTo = (audiences: PollAudience[]) =>
  ({
    OR: [{ visibility: 'public' }, { audience: { in: audiences } }],
  }) as const satisfies Prisma.PollWhereInput & Prisma.ConsultationWhereInput;

/**
 * As notícias e os documentos que uma conta vê (3B.8d): os públicos e os internos das
 * organizações de que é filiada ou simpatizante aprovada (os só para os filiados, só se for
 * filiada). Sem sessão: só os públicos.
 */
export async function contentVisibleTo(db: Database, principal: Principal | null) {
  if (!principal) return { visibility: 'public' } as const;
  const links = await db.organizationMember.findMany({
    where: { userId: principal.userId, status: 'approved' },
    select: { organizationId: true, kind: true },
  });
  return {
    OR: [
      { visibility: 'public' as const },
      ...links.map((l) => ({
        organizationId: l.organizationId,
        audience: {
          in: (l.kind === 'member' ? ['supporters', 'members'] : ['supporters']) as PollAudience[],
        },
      })),
    ],
  } satisfies Prisma.PostWhereInput & Prisma.DocumentWhereInput;
}
