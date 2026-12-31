import type { Principal } from '@republica/auth';
import type { Database } from '@republica/database';
import type { Role } from '@republica/validation';
import { ApiHttpError } from '../lib/errors.ts';
import type { AuthSessionStore } from './sessions.ts';
import { InvalidTokenError, type TokenVerifier } from './token.ts';

export interface RequestMeta {
  userAgent: string | undefined;
  /** Header X-Device-Id: liga a sessão a um dispositivo registado pelo próprio utilizador. */
  deviceId: string | undefined;
}

export interface AuthService {
  /** Autentica o pedido. Lança ApiHttpError 401/403 se não for possível. */
  authenticate(authorization: string | undefined, meta: RequestMeta): Promise<Principal>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOUCH_INTERVAL_MS = 5 * 60_000;

export interface AuthServiceDeps {
  db: Database;
  verifyToken: TokenVerifier;
  sessions: AuthSessionStore;
}

export function createAuthService({ db, verifyToken, sessions }: AuthServiceDeps): AuthService {
  /** Evita escrever na BD em cada pedido: no máximo uma atualização por sessão a cada 5 min. */
  const lastTouch = new Map<string, number>();

  async function provisionUser(userId: string, suggestedName: string | null) {
    // Primeiro login: cria a conta local com o papel base USER. Idempotente (corridas entre pedidos).
    await db.$transaction(async (tx) => {
      await tx.user.upsert({ where: { id: userId }, create: { id: userId }, update: {} });
      await tx.profile.upsert({
        where: { userId },
        create: { userId, displayName: suggestedName },
        update: {},
      });
      await tx.userPreferences.upsert({ where: { userId }, create: { userId }, update: {} });
      const hasUserRole = await tx.userRole.findFirst({
        where: { userId, roleKey: 'USER', revokedAt: null },
        select: { id: true },
      });
      if (!hasUserRole) await tx.userRole.create({ data: { userId, roleKey: 'USER' } });
      await tx.auditLog.create({
        data: { actorId: userId, action: 'user.provision', entityType: 'user', entityId: userId },
      });
    });
  }

  async function touchSession(principal: Principal, meta: RequestMeta) {
    const now = Date.now();
    if ((lastTouch.get(principal.sessionId) ?? 0) > now - TOUCH_INTERVAL_MS) return;
    lastTouch.set(principal.sessionId, now);

    const device =
      meta.deviceId && UUID.test(meta.deviceId)
        ? await db.device.findFirst({
            where: { id: meta.deviceId, userId: principal.userId, revokedAt: null },
            select: { id: true },
          })
        : null;

    await db.session.upsert({
      where: { authSessionId: principal.sessionId },
      create: {
        authSessionId: principal.sessionId,
        userId: principal.userId,
        deviceId: device?.id ?? null,
        userAgent: meta.userAgent?.slice(0, 400) ?? null,
      },
      update: { lastSeenAt: new Date(), ...(device && { deviceId: device.id }) },
    });
    if (device)
      await db.device.update({ where: { id: device.id }, data: { lastSeenAt: new Date() } });
  }

  return {
    async authenticate(authorization, meta) {
      const token = /^Bearer (.+)$/i.exec(authorization ?? '')?.[1];
      if (!token) throw new ApiHttpError('UNAUTHORIZED');

      let claims;
      try {
        claims = await verifyToken(token);
      } catch (err) {
        const issue = err instanceof InvalidTokenError ? err.reason : 'invalid';
        throw new ApiHttpError('UNAUTHORIZED', [{ path: 'token', issue }]);
      }

      // Sessão revogada (logout remoto) → token rejeitado mesmo antes de expirar.
      if (!(await sessions.isActive(claims.sessionId, claims.userId))) {
        throw new ApiHttpError('UNAUTHORIZED', [{ path: 'session', issue: 'revoked' }]);
      }

      let user = await db.user.findUnique({
        where: { id: claims.userId },
        select: { status: true, deletedAt: true },
      });
      if (!user) {
        await provisionUser(claims.userId, claims.suggestedName);
        user = { status: 'active', deletedAt: null };
      }
      if (user.status !== 'active' || user.deletedAt) {
        throw new ApiHttpError('FORBIDDEN', [{ path: 'account', issue: user.status }]);
      }

      const grants = await db.userRole.findMany({
        where: { userId: claims.userId, revokedAt: null },
        select: {
          roleKey: true,
          scopeRegionId: true,
          scopeMunicipalityId: true,
          scopeOrganizationId: true,
        },
      });

      // Cada filiação aprovada numa organização verificada é o papel de membro nela (3B.8c):
      // os filiados escrevem propostas e enviam-nas para revisão no painel da organização.
      const filiations = await db.organizationMember.findMany({
        where: {
          userId: claims.userId,
          kind: 'member',
          status: 'approved',
          organization: { status: 'verified' },
        },
        select: { organizationId: true },
      });

      const principal: Principal = {
        userId: claims.userId,
        sessionId: claims.sessionId,
        aal: claims.aal,
        roles: [
          ...grants.map((g) => ({
            role: g.roleKey as Role,
            scopeRegionId: g.scopeRegionId,
            scopeMunicipalityId: g.scopeMunicipalityId,
            scopeOrganizationId: g.scopeOrganizationId,
          })),
          ...filiations.map((f) => ({
            role: 'MEMBER' as const,
            scopeOrganizationId: f.organizationId,
          })),
        ],
      };

      await touchSession(principal, meta);
      return principal;
    },
  };
}
