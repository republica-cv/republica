import { effectivePermissions, needsMfa } from '@republica/auth';
import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  deviceSchema,
  idParamsSchema,
  meSchema,
  registerDeviceSchema,
  sessionSchema,
  updateProfileSchema,
  type Locale,
  type Me,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AuthSessionStore } from '../../auth/sessions.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { requirePrincipal } from '../../plugins/access-policy.ts';

const errors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
  429: apiErrorSchema,
};

/** Conta do próprio utilizador: perfil, sessões e dispositivos (especificação §14). */
export const meRoutes: FastifyPluginAsyncZod<{ db: Database; sessions: AuthSessionStore }> = async (
  app,
  { db, sessions },
) => {
  async function loadMe(
    userId: string,
    principal: Parameters<typeof effectivePermissions>[0],
  ): Promise<Me> {
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        profile: {
          select: {
            displayName: true,
            bio: true,
            municipality: { select: { slug: true, name: true } },
          },
        },
        preferences: {
          select: { locale: true, theme: true, reducedMotion: true, fontScale: true },
        },
        roles: {
          where: { revokedAt: null },
          select: {
            roleKey: true,
            scopeRegion: { select: { slug: true } },
            scopeMunicipality: { select: { slug: true } },
          },
        },
      },
    });
    return {
      id: user.id,
      profile: {
        displayName: user.profile?.displayName ?? null,
        bio: user.profile?.bio ?? null,
        municipality: user.profile?.municipality ?? null,
      },
      roles: user.roles.map((r) => ({
        role: r.roleKey as Me['roles'][number]['role'],
        scopeRegion: r.scopeRegion?.slug ?? null,
        scopeMunicipality: r.scopeMunicipality?.slug ?? null,
      })),
      permissions: effectivePermissions(principal),
      mfa: { required: needsMfa(principal), aal: principal.aal },
      preferences: {
        locale: (user.preferences?.locale ?? 'pt-PT') as Locale,
        theme: user.preferences?.theme ?? 'system',
        reducedMotion: user.preferences?.reducedMotion ?? false,
        fontScale: Number(user.preferences?.fontScale ?? 1),
      },
    };
  }

  async function audit(actorId: string, action: string, entityId: string, after?: object) {
    await db.auditLog.create({
      data: { actorId, action, entityType: 'session', entityId, after: after ?? {} },
    });
  }

  app.get(
    '/me',
    {
      config: { access: 'authenticated' },
      schema: { tags: ['conta'], summary: 'A minha conta', response: { 200: meSchema, ...errors } },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      return loadMe(principal.userId, principal);
    },
  );

  app.patch(
    '/me/profile',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['conta'],
        summary: 'Editar o meu perfil',
        body: updateProfileSchema,
        response: { 200: meSchema, ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const { displayName, bio, municipality } = request.body;

      let municipalityId: string | null | undefined;
      if (municipality === null) municipalityId = null;
      else if (municipality !== undefined) {
        const found = await db.municipality.findUnique({
          where: { slug: municipality },
          select: { id: true },
        });
        if (!found) {
          throw new ApiHttpError('VALIDATION_ERROR', [
            { path: 'body.municipality', issue: 'unknown' },
          ]);
        }
        municipalityId = found.id;
      }

      await db.profile.update({
        where: { userId: principal.userId },
        data: {
          ...(displayName !== undefined && { displayName }),
          ...(bio !== undefined && { bio }),
          ...(municipalityId !== undefined && { municipalityId }),
        },
      });
      return loadMe(principal.userId, principal);
    },
  );

  // ── Sessões ──
  app.get(
    '/me/sessions',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['conta'],
        summary: 'Sessões ativas da minha conta',
        response: { 200: z.object({ data: z.array(sessionSchema) }), ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const active = await sessions.list(principal.userId);
      const links = await db.session.findMany({
        where: { authSessionId: { in: active.map((s) => s.id) } },
        select: {
          authSessionId: true,
          device: { select: { id: true, name: true, platform: true, revokedAt: true } },
        },
      });
      const deviceBySession = new Map(links.map((l) => [l.authSessionId, l.device]));
      return {
        data: active.map((s) => {
          const device = deviceBySession.get(s.id);
          return {
            id: s.id,
            current: s.id === principal.sessionId,
            createdAt: s.createdAt.toISOString(),
            lastActiveAt: s.lastActiveAt.toISOString(),
            userAgent: s.userAgent,
            aal: s.aal,
            device:
              device && !device.revokedAt
                ? { id: device.id, name: device.name, platform: device.platform }
                : null,
          };
        }),
      };
    },
  );

  app.delete(
    '/me/sessions/:id',
    {
      config: { access: { permission: 'self:sessions' } },
      schema: {
        tags: ['conta'],
        summary: 'Terminar uma sessão (pode ser a atual: equivale a sair)',
        params: idParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      const principal = requirePrincipal(request);
      const revoked = await sessions.revoke(principal.userId, [request.params.id]);
      if (revoked.length === 0) throw new ApiHttpError('NOT_FOUND');
      await db.session.updateMany({
        where: { authSessionId: request.params.id },
        data: { revokedAt: new Date() },
      });
      await audit(principal.userId, 'session.revoke', request.params.id);
      return reply.status(204).send(null);
    },
  );

  app.post(
    '/me/sessions/revoke-others',
    {
      config: { access: { permission: 'self:sessions' } },
      schema: {
        tags: ['conta'],
        summary: 'Terminar todas as outras sessões',
        response: { 200: z.object({ revoked: z.number().int() }), ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const others = (await sessions.list(principal.userId))
        .map((s) => s.id)
        .filter((id) => id !== principal.sessionId);
      const revoked = await sessions.revoke(principal.userId, others);
      await db.session.updateMany({
        where: { authSessionId: { in: revoked } },
        data: { revokedAt: new Date() },
      });
      if (revoked.length > 0) {
        await audit(principal.userId, 'session.revoke_others', principal.sessionId, { revoked });
      }
      return { revoked: revoked.length };
    },
  );

  // ── Dispositivos ──
  app.get(
    '/me/devices',
    {
      config: { access: { permission: 'self:read' } },
      schema: {
        tags: ['conta'],
        summary: 'Dispositivos registados',
        response: { 200: z.object({ data: z.array(deviceSchema) }), ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const current = await db.session.findUnique({
        where: { authSessionId: principal.sessionId },
        select: { deviceId: true },
      });
      const devices = await db.device.findMany({
        where: { userId: principal.userId, revokedAt: null },
        orderBy: { lastSeenAt: 'desc' },
        select: { id: true, name: true, platform: true, appVersion: true, lastSeenAt: true },
      });
      return {
        data: devices.map((d) => ({
          ...d,
          lastSeenAt: d.lastSeenAt.toISOString(),
          current: d.id === current?.deviceId,
        })),
      };
    },
  );

  app.post(
    '/me/devices',
    {
      config: { access: { permission: 'self:update' } },
      schema: {
        tags: ['conta'],
        summary: 'Registar este dispositivo (idempotente pelo id gerado no cliente)',
        body: registerDeviceSchema,
        response: { 200: deviceSchema, ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const { id, platform, name, appVersion } = request.body;

      const existing = await db.device.findUnique({ where: { id }, select: { userId: true } });
      // Um id de dispositivo de outra conta nunca é reaproveitado (nem se revela que existe).
      if (existing && existing.userId !== principal.userId) throw new ApiHttpError('CONFLICT');

      const device = await db.device.upsert({
        where: { id },
        create: { id, userId: principal.userId, platform, name, appVersion: appVersion ?? null },
        update: { name, appVersion: appVersion ?? null, lastSeenAt: new Date(), revokedAt: null },
        select: { id: true, name: true, platform: true, appVersion: true, lastSeenAt: true },
      });
      await db.session.updateMany({
        where: { authSessionId: principal.sessionId, userId: principal.userId },
        data: { deviceId: device.id },
      });
      return { ...device, lastSeenAt: device.lastSeenAt.toISOString(), current: true };
    },
  );

  app.delete(
    '/me/devices/:id',
    {
      config: { access: { permission: 'self:sessions' } },
      schema: {
        tags: ['conta'],
        summary: 'Remover um dispositivo e terminar as suas sessões',
        params: idParamsSchema,
        response: { 200: z.object({ revokedSessions: z.number().int() }), ...errors },
      },
    },
    async (request) => {
      const principal = requirePrincipal(request);
      const device = await db.device.findFirst({
        where: { id: request.params.id, userId: principal.userId, revokedAt: null },
        select: { id: true },
      });
      if (!device) throw new ApiHttpError('NOT_FOUND');

      const linked = await db.session.findMany({
        where: { deviceId: device.id, revokedAt: null, authSessionId: { not: null } },
        select: { authSessionId: true },
      });
      const revoked = await sessions.revoke(
        principal.userId,
        linked.flatMap((s) => (s.authSessionId ? [s.authSessionId] : [])),
      );
      await db.session.updateMany({
        where: { deviceId: device.id },
        data: { revokedAt: new Date() },
      });
      await db.device.update({
        where: { id: device.id },
        data: { revokedAt: new Date(), pushToken: null },
      });
      await db.auditLog.create({
        data: {
          actorId: principal.userId,
          action: 'device.revoke',
          entityType: 'device',
          entityId: device.id,
          after: { revokedSessions: revoked },
        },
      });
      return { revokedSessions: revoked.length };
    },
  );
};
