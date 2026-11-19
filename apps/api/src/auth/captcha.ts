/**
 * CAPTCHA que respeita a privacidade (docs/security.md): Cloudflare Turnstile,
 * verificado no servidor. O token só serve uma vez e expira em 5 minutos.
 */
export interface CaptchaVerifier {
  /** true se o token for válido para este pedido. Falhas de rede contam como inválido. */
  verify(token: string | undefined, remoteIp: string): Promise<boolean>;
}

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function createTurnstileVerifier(options: {
  secret: string;
  fetch?: typeof fetch;
}): CaptchaVerifier {
  const http = options.fetch ?? fetch;
  return {
    async verify(token, remoteIp) {
      if (!token) return false;
      try {
        const res = await http(SITEVERIFY, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: options.secret,
            response: token,
            remoteip: remoteIp,
          }),
          signal: AbortSignal.timeout(5000),
        });
        const body = (await res.json()) as { success?: unknown };
        return res.ok && body.success === true;
      } catch {
        return false;
      }
    },
  };
}

/** Sem CAPTCHA: só em desenvolvimento e testes (a API recusa-o em staging e produção). */
export const noCaptcha: CaptchaVerifier = { verify: async () => true };
