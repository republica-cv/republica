import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { afterSignIn } from '@/lib/auth/after-sign-in';
import {
  failureOf,
  FLOW_COOKIE_OPTIONS,
  GOOGLE_FLOW_COOKIE,
  GOOGLE_SIGNUP_COOKIE,
  googleApi,
  googleCallbackUrl,
  openSession,
  readJsonCookie,
  SIGNUP_COOKIE_OPTIONS,
  type GoogleFailure,
  type GoogleFlow,
  type GoogleSignup,
} from '@/lib/auth/google';

/**
 * Regresso da Google (ADR-017). Confirma o `state`, entrega o código à API (que o troca
 * com a chave secreta) e, conforme a resposta, abre a sessão ou pede os termos (conta nova).
 */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const store = await cookies();
  const flow = readJsonCookie<GoogleFlow>(store.get(GOOGLE_FLOW_COOKIE)?.value);
  // O cookie só serve uma vez.
  store.set(GOOGLE_FLOW_COOKIE, '', { ...FLOW_COOKIE_OPTIONS, maxAge: 0 });

  const locale = flow?.locale ?? routing.defaultLocale;
  const go = (href: string) =>
    NextResponse.redirect(new URL(getPathname({ href, locale }), request.nextUrl.origin), {
      status: 303,
    });
  const fail = (reason: GoogleFailure) => go(`/entrar?google=${reason}`);

  const code = query.get('code');
  // Cancelado na Google, ou `state` que não é o nosso (pedido forjado): não segue.
  if (!flow || !code || query.get('state') !== flow.state) return fail('erro');

  try {
    const result = await googleApi(locale).google({
      code,
      codeVerifier: flow.verifier,
      redirectUri: googleCallbackUrl(),
      nonce: flow.nonce,
      locale: locale === 'en' ? 'en' : 'pt-PT',
    });
    if (result.status === 'needs_terms') {
      const signup: GoogleSignup = {
        ticket: result.ticket,
        email: result.email,
        displayName: result.displayName,
        next: flow.next,
      };
      store.set(GOOGLE_SIGNUP_COOKIE, JSON.stringify(signup), SIGNUP_COOKIE_OPTIONS);
      return go('/criar-conta/google');
    }
    if (!(await openSession(result))) return fail('erro');
    return go(await afterSignIn(flow.next));
  } catch (e) {
    return fail(failureOf(e));
  }
}
