import type { Database } from '@republica/database';
import {
  apiErrorSchema,
  googleAuthResponseSchema,
  googleSignInSchema,
  googleSignUpSchema,
  type GoogleAuthResponse,
} from '@republica/validation';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AccountProvider } from '../../auth/accounts.ts';
import {
  GoogleAuthError,
  type GoogleAuthClient,
  type GoogleIdentity,
  type SignupTickets,
} from '../../auth/google.ts';
import { ApiHttpError } from '../../lib/errors.ts';
import { provisionAccount } from './register.ts';

const errors = { 400: apiErrorSchema, 429: apiErrorSchema, 503: apiErrorSchema };
const CALLBACK_PATH = '/auth/google/callback';

/**
 * Entrar com Google (ADR-017), chamado só pelo servidor da web:
 * 1. `POST /auth/google` troca o código da Google (com a prova PKCE) e confirma a identidade.
 *    Com conta: devolve um token de uso único para a web abrir a sessão. Sem conta: devolve
 *    um bilhete curto para a pessoa aceitar os termos.
 * 2. `POST /auth/google/complete` cria a conta (as mesmas regras do registo, ADR-016) e abre
 *    a sessão.
 * O registo direto no fornecedor continua desligado: as contas só nascem aqui ou no registo.
 */
export const googleAuthRoutes: FastifyPluginAsyncZod<{
  db: Database;
  /** null = indisponível (falta configuração): 503. */
  google: GoogleAuthClient | null;
  accounts: AccountProvider | null;
  tickets: SignupTickets | null;
  publicWebUrl: string;
  /** Fora de staging e produção aceita-se o regresso a `http://localhost:<porta>`. */
  allowLocalhost: boolean;
}> = async (app, { db, google, accounts, tickets, publicWebUrl, allowLocalhost }) => {
  /** Só os endereços de regresso do nosso site (os mesmos registados na Google). */
  function allowedRedirect(uri: string) {
    if (uri === `${publicWebUrl}${CALLBACK_PATH}`) return true;
    if (!allowLocalhost) return false;
    const url = new URL(uri);
    return (
      url.protocol === 'http:' &&
      url.hostname === 'localhost' &&
      url.pathname === CALLBACK_PATH &&
      !url.search
    );
  }

  /** Conta existente: confirma o email se preciso (a Google já o confirmou) e abre a sessão. */
  async function signIn(
    available: AccountProvider,
    email: string,
    existing: { userId: string; confirmed: boolean },
  ): Promise<GoogleAuthResponse> {
    if (!existing.confirmed) await available.confirmEmail(existing.userId);
    return { status: 'signed_in', token: await available.signInToken(email) };
  }

  const providerDown =
    (request: { log: { error: (o: object, m: string) => void } }) =>
    (e: unknown): never => {
      request.log.error({ err: e }, 'Google: fornecedor de autenticação indisponível');
      throw new ApiHttpError('SERVICE_UNAVAILABLE');
    };

  app.post(
    '/auth/google',
    {
      config: { access: 'public', rateLimit: { max: 20, timeWindow: '1 hour' } },
      schema: {
        tags: ['contas'],
        summary: 'Entrar com Google: troca o código e abre a sessão (ou pede os termos)',
        body: googleSignInSchema,
        response: { 200: googleAuthResponseSchema, ...errors },
      },
    },
    async (request) => {
      if (!google || !accounts || !tickets) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      const { code, codeVerifier, redirectUri, nonce } = request.body;
      if (!allowedRedirect(redirectUri)) {
        throw new ApiHttpError('VALIDATION_ERROR', [
          { path: 'body.redirectUri', issue: 'invalid' },
        ]);
      }

      let identity: GoogleIdentity;
      try {
        identity = await google.exchange({ code, codeVerifier, redirectUri, nonce });
      } catch (e) {
        if (e instanceof GoogleAuthError) {
          throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.code', issue: e.reason }]);
        }
        request.log.error({ err: e }, 'Google: falha na troca do código');
        throw new ApiHttpError('SERVICE_UNAVAILABLE');
      }

      const existing = await accounts.findByEmail(identity.email).catch(providerDown(request));
      if (existing) return signIn(accounts, identity.email, existing).catch(providerDown(request));

      return {
        status: 'needs_terms',
        ticket: await tickets.issue(identity),
        email: identity.email,
        displayName: identity.name ?? identity.email.split('@')[0] ?? identity.email,
      } satisfies GoogleAuthResponse;
    },
  );

  app.post(
    '/auth/google/complete',
    {
      config: { access: 'public', rateLimit: { max: 10, timeWindow: '1 hour' } },
      schema: {
        tags: ['contas'],
        summary: 'Entrar com Google: criar a conta depois de aceitar os termos',
        body: googleSignUpSchema,
        response: { 200: googleAuthResponseSchema, ...errors },
      },
    },
    async (request) => {
      if (!accounts || !tickets) throw new ApiHttpError('SERVICE_UNAVAILABLE');
      const { ticket, displayName, locale } = request.body;
      const identity = await tickets.read(ticket);
      if (!identity) {
        throw new ApiHttpError('VALIDATION_ERROR', [{ path: 'body.ticket', issue: 'expired' }]);
      }

      // Entretanto pode ter sido criada (outro separador, ou o registo por email).
      const existing = await accounts.findByEmail(identity.email).catch(providerDown(request));
      if (existing) return signIn(accounts, identity.email, existing).catch(providerDown(request));

      const created = await accounts
        .createConfirmed({ email: identity.email, displayName })
        .catch(providerDown(request));
      if (created.kind === 'exists') {
        const found = await accounts.findByEmail(identity.email).catch(providerDown(request));
        if (!found) throw new ApiHttpError('SERVICE_UNAVAILABLE');
        return signIn(accounts, identity.email, found).catch(providerDown(request));
      }

      try {
        await provisionAccount(db, {
          userId: created.userId,
          displayName,
          locale,
          requestId: request.id,
          method: 'google',
        });
      } catch (error) {
        // Sem a conta local, a do fornecedor não deve ficar.
        await accounts.remove(created.userId).catch((e: unknown) => {
          request.log.error({ err: e }, 'Google: não foi possível desfazer a conta criada');
        });
        throw error;
      }
      return {
        status: 'signed_in',
        token: await accounts.signInToken(identity.email).catch(providerDown(request)),
      } satisfies GoogleAuthResponse;
    },
  );
};
