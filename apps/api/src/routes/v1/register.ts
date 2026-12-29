import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  LEGAL_TEXT_VERSION,
  type Locale,
  passwordResetSchema,
  registerResponseSchema,
  registerSchema,
  type RegisterResponse,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AccountProvider } from '../../auth/accounts.ts';
import type { CaptchaVerifier } from '../../auth/captcha.ts';
import {
  accountExistsEmail,
  confirmSignupEmail,
  passwordResetEmail,
} from '../../email/templates.ts';
import type { EmailSender } from '../../email/sender.ts';
import { ApiHttpError } from '../../lib/errors.ts';

const errors = { 400: apiErrorSchema, 429: apiErrorSchema, 503: apiErrorSchema };
const CHECK_EMAIL: RegisterResponse = { status: 'check_email' };

/** Máximo de emails por endereço e por hora (o resto é aceite em silêncio). */
const EMAILS_PER_HOUR = 3;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Limite por endereço, em memória (uma instância da API). Com várias instâncias passa
 * para Redis (Fase 6). Evita usar o registo para encher a caixa de alguém.
 */
export function createEmailThrottle(now: () => number = Date.now) {
  const sent = new Map<string, number[]>();
  return {
    allow(email: string): boolean {
      const since = now() - HOUR_MS;
      const recent = (sent.get(email) ?? []).filter((t) => t > since);
      if (recent.length >= EMAILS_PER_HOUR) {
        sent.set(email, recent);
        return false;
      }
      sent.set(email, [...recent, now()]);
      // Limpeza ocasional (o mapa não cresce sem fim).
      if (sent.size > 10_000) {
        for (const [key, times] of sent) if (!times.some((t) => t > since)) sent.delete(key);
      }
      return true;
    },
  };
}
export type EmailThrottle = ReturnType<typeof createEmailThrottle>;

/**
 * A conta local de quem se regista (ADR-016 e ADR-017): perfil, preferências, papel `USER`,
 * consentimentos com a versão do texto e auditoria. Idempotente (pedidos repetidos).
 */
export async function provisionAccount(
  db: Database,
  input: {
    userId: string;
    displayName: string;
    locale: Locale;
    requestId: string;
    /** Como a conta foi criada (fica na auditoria). */
    method: 'email' | 'google';
  },
) {
  const { userId, displayName, locale } = input;
  await db.$transaction(async (tx) => {
    await tx.user.upsert({ where: { id: userId }, create: { id: userId }, update: {} });
    // Conta por confirmar: vale o último pedido (quem confirmar pode mudar o nome).
    await tx.profile.upsert({
      where: { userId },
      create: { userId, displayName },
      update: { displayName },
    });
    await tx.userPreferences.upsert({
      where: { userId },
      create: { userId, locale },
      update: {},
    });
    const hasUserRole = await tx.userRole.findFirst({
      where: { userId, roleKey: 'USER', revokedAt: null },
      select: { id: true },
    });
    if (!hasUserRole) await tx.userRole.create({ data: { userId, roleKey: 'USER' } });
    for (const type of ['terms', 'privacy'] as const) {
      const given = await tx.consent.findFirst({
        where: { userId, type, textVersion: LEGAL_TEXT_VERSION, revokedAt: null },
        select: { id: true },
      });
      if (!given) {
        await tx.consent.create({ data: { userId, type, textVersion: LEGAL_TEXT_VERSION } });
      }
    }
    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: 'user.register',
        entityType: 'user',
        entityId: userId,
        after: {
          consents: ['terms', 'privacy'],
          textVersion: LEGAL_TEXT_VERSION,
          ...(input.method === 'google' && { method: 'google' }),
        },
        requestId: input.requestId,
      },
    });
  });
}

/**
 * Registo público (ADR-016). A resposta é **sempre a mesma** (`check_email`), exista ou
 * não uma conta: quem pede não fica a saber quem está registado. A password escolhe-se
 * depois de confirmar o email (na web), por quem controla a caixa de correio.
 */
export const registerRoutes: FastifyPluginAsyncZod<{
  db: Database;
  /** null = registo indisponível (falta configuração): 503. */
  accounts: AccountProvider | null;
  captcha: CaptchaVerifier | null;
  email: EmailSender | null;
  publicWebUrl: string;
  throttle: EmailThrottle;
}> = async (app, { db, accounts, captcha, email, publicWebUrl, throttle }) => {
  app.post(
    '/auth/register',
    {
      config: {
        access: 'public',
        // Por IP: poucas contas por hora (além do limite global da API).
        rateLimit: { max: 5, timeWindow: '1 hour' },
      },
      schema: {
        tags: ['contas'],
        summary: 'Criar conta (confirmação por email; a password define-se depois)',
        body: registerSchema,
        response: { 202: registerResponseSchema, ...errors },
      },
    },
    async (request, reply) => {
      if (!accounts || !captcha || !email) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      const { email: address, displayName, locale, captchaToken } = request.body;

      if (!(await captcha.verify(captchaToken, request.ip))) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.captchaToken', issue: 'captcha' },
        ]);
      }
      const done = () => reply.status(202).send(CHECK_EMAIL);
      if (!throttle.allow(address)) return done();

      const result = await accounts
        .createUnconfirmed({ email: address, displayName })
        .catch((e: unknown) => {
          request.log.error({ err: e }, 'Registo: fornecedor de autenticação indisponível');
          throw new ApiHttpError('SERVICE_UNAVAILABLE');
        });
      if (result.kind === 'invalid_email') {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.email', issue: 'invalid' }]);
      }
      const localePath = locale === 'en' ? '/en' : '';

      if (result.kind === 'exists') {
        await send(
          accountExistsEmail(locale, address, {
            signIn: `${publicWebUrl}${localePath}/entrar`,
            recover: `${publicWebUrl}${localePath}/recuperar-password`,
          }),
        );
        return done();
      }

      try {
        await provisionAccount(db, {
          userId: result.userId,
          displayName,
          locale,
          requestId: request.id,
          method: 'email',
        });
      } catch (error) {
        // Sem a conta local, a do fornecedor não deve ficar: desfaz e pede para tentar de novo.
        await accounts.remove(result.userId).catch((e: unknown) => {
          request.log.error({ err: e }, 'Registo: não foi possível desfazer a conta criada');
        });
        throw error;
      }

      // A página só confirma quando a pessoa carrega no botão: os antivírus de email que
      // abrem as ligações não gastam o token (que só serve uma vez).
      const link = new URL(`${publicWebUrl}${localePath}/confirmar-email`);
      link.searchParams.set('token', result.tokenHash);
      await send(confirmSignupEmail(locale, address, link.toString()));
      return done();

      /** Falha no envio: 503 nos dois casos (não revela se a conta já existia). */
      async function send(message: Parameters<EmailSender['send']>[0]) {
        try {
          await email?.send(message);
        } catch (e) {
          request.log.error({ err: e }, 'Registo: falha no envio do email');
          throw new ApiHttpError('SERVICE_UNAVAILABLE');
        }
      }
    },
  );

  app.post(
    '/auth/password-reset',
    {
      config: {
        access: 'public',
        // Por IP, além do limite por endereço (o mesmo do registo).
        rateLimit: { max: 5, timeWindow: '1 hour' },
      },
      schema: {
        tags: ['contas'],
        summary: 'Recuperar a password: envia uma ligação de uso único (resposta sempre igual)',
        body: passwordResetSchema,
        response: { 202: registerResponseSchema, ...errors },
      },
    },
    async (request, reply) => {
      if (!accounts || !email) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      const { email: address, locale } = request.body;
      const done = () => reply.status(202).send(CHECK_EMAIL);
      if (!throttle.allow(address)) return done();

      const unavailable = (e: unknown) => {
        request.log.error(
          { err: e },
          'Recuperar password: fornecedor de autenticação indisponível',
        );
        throw new ApiHttpError('SERVICE_UNAVAILABLE');
      };
      const account = await accounts.findByEmail(address).catch(unavailable);
      // Sem conta, ou por confirmar (a confirmação do registo já leva a escolher a password):
      // a mesma resposta, sem enviar nada.
      if (!account?.confirmed) return done();

      // O mesmo token de uso único de «Entrar com Google»: a web troca-o por uma sessão e
      // segue para «escolher a password». Abrir a página não gasta o token (só o botão).
      const token = await accounts.signInToken(address).catch(unavailable);
      const localePath = locale === 'en' ? '/en' : '';
      const link = new URL(`${publicWebUrl}${localePath}/recuperar-password/continuar`);
      link.searchParams.set('token', token);
      try {
        await email.send(passwordResetEmail(locale, address, link.toString()));
      } catch (e) {
        request.log.error({ err: e }, 'Recuperar password: falha no envio do email');
        throw new ApiHttpError('SERVICE_UNAVAILABLE');
      }
      return done();
    },
  );
};
