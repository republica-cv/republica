'use client';

import { ApiClientError, createApiClient } from '@republica/api-client';
import { Button } from '@republica/ui';
import { LOCALES, registerSchema, type Locale } from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { FormMessage, TextField, useAuthError } from './fields';

type Fields = Partial<Record<'email' | 'displayName' | 'acceptTerms', string>>;
type State =
  | { status: 'idle' | 'sending'; error?: string; fields?: Fields }
  | { status: 'sent'; email: string };

interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Carrega o script do Turnstile uma vez (só nesta página). */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SRC}"]`);
    const script =
      existing ??
      Object.assign(document.createElement('script'), { src: TURNSTILE_SRC, async: true });
    script.addEventListener('load', () =>
      window.turnstile ? resolve(window.turnstile) : reject(),
    );
    script.addEventListener('error', () => reject(new Error('turnstile')));
    if (!existing) document.head.append(script);
  });
}

/** Widget do Turnstile (Cloudflare): devolve o token por callback; `reset` pede um novo. */
function useTurnstile(siteKey: string, language: string) {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey || !ref.current) return;
    const element = ref.current;
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return;
        widget.current = turnstile.render(element, {
          sitekey: siteKey,
          action: 'register',
          language,
          theme: 'auto',
          callback: (value: string) => setToken(value),
          'expired-callback': () => setToken(null),
          'error-callback': () => setToken(null),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, language]);

  const reset = () => {
    setToken(null);
    if (widget.current) window.turnstile?.reset(widget.current);
  };
  return { ref, token, failed, reset };
}

/**
 * Criar conta (ADR-016). Fala diretamente com a API a partir do navegador: os limites
 * por IP e o Turnstile veem o IP de quem pede (não o do servidor da web).
 */
export function RegisterForm({ apiUrl, siteKey }: { apiUrl: string; siteKey: string }) {
  const t = useTranslations('auth');
  const error = useAuthError();
  const uiLocale = useLocale();
  const locale: Locale = (LOCALES as readonly string[]).includes(uiLocale)
    ? (uiLocale as Locale)
    : 'pt-PT';
  const {
    ref: captchaRef,
    token: captchaToken,
    failed: captchaFailed,
    reset: resetCaptcha,
  } = useTurnstile(siteKey, uiLocale);
  const [state, setState] = useState<State>({ status: 'idle' });

  if (state.status === 'sent') {
    return (
      <div role="status" className="flex flex-col gap-2">
        <h2 className="font-heading text-h5 text-fg">{t('register.sentTitle')}</h2>
        <p className="text-body text-fg">{t('register.sent', { email: state.email })}</p>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      email: String(form.get('email') ?? ''),
      displayName: String(form.get('displayName') ?? ''),
      locale,
      acceptTerms: form.get('acceptTerms') === 'on',
      ...(captchaToken && { captchaToken }),
    };
    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      const fields: Fields = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if (field === 'email') fields.email = 'invalidEmail';
        if (field === 'displayName') fields.displayName = 'displayNameInvalid';
        if (field === 'acceptTerms') fields.acceptTerms = 'termsRequired';
      }
      setState({ status: 'idle', fields });
      return;
    }
    if (siteKey && !captchaToken) {
      setState({ status: 'idle', error: 'captchaRequired' });
      return;
    }

    setState({ status: 'sending' });
    try {
      await createApiClient({ baseUrl: apiUrl, locale }).auth.register(parsed.data);
      setState({ status: 'sent', email: parsed.data.email });
    } catch (e) {
      // O token do Turnstile só serve uma vez: pede outro para a próxima tentativa.
      resetCaptcha();
      const details = e instanceof ApiClientError ? e.details.map((d) => d.path) : [];
      if (details.includes('body.captchaToken')) setState({ status: 'idle', error: 'captcha' });
      else if (details.includes('body.email')) {
        setState({ status: 'idle', fields: { email: 'invalidEmail' } });
      } else if (e instanceof ApiClientError && e.code === 'RATE_LIMITED') {
        setState({ status: 'idle', error: 'RATE_LIMITED' });
      } else setState({ status: 'idle', error: 'UNAVAILABLE' });
    }
  }

  const fields = state.fields ?? {};
  const legalLink = (href: '/termos' | '/privacidade') =>
    function LegalLink(chunks: ReactNode) {
      return (
        <Link
          href={href}
          target="_blank"
          rel="noopener"
          className="font-semibold text-link underline underline-offset-2"
        >
          {chunks}
        </Link>
      );
    };

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4" noValidate>
      {state.error && <FormMessage tone="error">{error(state.error) ?? ''}</FormMessage>}
      <TextField
        name="displayName"
        label={t('fields.displayName')}
        hint={t('register.displayNameHint')}
        autoComplete="nickname"
        maxLength={120}
        required
        error={error(fields.displayName)}
      />
      <TextField
        name="email"
        type="email"
        label={t('fields.email')}
        autoComplete="email"
        maxLength={254}
        required
        error={error(fields.email)}
      />
      <div className="flex flex-col gap-1">
        <div className="flex items-start gap-3">
          <input
            id="campo-acceptTerms"
            name="acceptTerms"
            type="checkbox"
            required
            aria-invalid={fields.acceptTerms ? true : undefined}
            aria-describedby={
              fields.acceptTerms
                ? 'campo-acceptTerms-dica campo-acceptTerms-erro'
                : 'campo-acceptTerms-dica'
            }
            className="mt-1 size-5 shrink-0 accent-primary"
          />
          <label htmlFor="campo-acceptTerms" className="text-body-sm text-fg">
            {t.rich('register.terms', {
              terms: legalLink('/termos'),
              privacy: legalLink('/privacidade'),
            })}
          </label>
        </div>
        <p id="campo-acceptTerms-dica" className="ml-8 text-caption text-fg-muted">
          {t('register.termsNote')}
        </p>
        {fields.acceptTerms && (
          <p id="campo-acceptTerms-erro" className="ml-8 text-caption font-semibold text-negative">
            {error(fields.acceptTerms)}
          </p>
        )}
      </div>
      {siteKey && (
        <div role="group" aria-label={t('register.captcha')} className="min-h-16">
          <div ref={captchaRef} />
          {captchaFailed && (
            <p className="text-caption font-semibold text-negative">{error('UNAVAILABLE')}</p>
          )}
        </div>
      )}
      <Button type="submit" loading={state.status === 'sending'}>
        {state.status === 'sending' ? t('register.pending') : t('register.submit')}
      </Button>
    </form>
  );
}
