import type { TotpEnrollment } from '@republica/auth/gateway';
import { signInSchema, totpCodeSchema, type Me } from '@republica/validation';
import { Button, FormMessage, LoadingState, SubmitButton, TextField } from '@republica/ui';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useSession } from '@/lib/session';

/**
 * Entrar e Perfil (entrega 1.10b). Validação local com os esquemas da API; os erros do
 * fornecedor chegam como códigos nossos (`auth.errors.*`), nunca como texto dele.
 */

const text = (form: HTMLFormElement, name: string) => {
  const value = new FormData(form).get(name);
  return typeof value === 'string' ? value : '';
};

function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full items-center justify-center p-8">
      <section
        aria-labelledby="auth-titulo"
        className="flex w-full max-w-md flex-col gap-5 rounded-xl bg-card p-8 shadow-md"
      >
        <h1 id="auth-titulo" className="font-editorial text-h2 text-fg">
          {title}
        </h1>
        <p className="text-body-sm text-fg-muted">{intro}</p>
        {children}
      </section>
    </div>
  );
}

const linkButton = 'self-start text-body-sm font-semibold text-link underline';

/** Rota /entrar: o passo certo do login conforme o estado da sessão. */
export function SignInPage() {
  const session = useSession();
  const t = useTranslations();
  switch (session.status) {
    case 'loading':
      return <LoadingState label={t('states.loading')} className="m-8" />;
    case 'unavailable':
      return <FormMessage tone="error">{t('mobile.authUnavailable')}</FormMessage>;
    case 'error':
      return <LoadError error={new Error()} onRetry={() => void session.refresh()} />;
    case 'needsCode':
      return <VerifyForm />;
    case 'needsEnroll':
      return <EnrollForm />;
    case 'signedIn':
      return <Navigate to="/perfil" />;
    case 'signedOut':
      return <SignInForm />;
  }
}

function SignInForm() {
  const t = useTranslations('auth');
  const tm = useTranslations('mobile');
  const session = useSession();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const parsed = signInSchema.safeParse({
      email: text(event.currentTarget, 'email'),
      password: text(event.currentTarget, 'password'),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        next[field] = field === 'email' ? 'invalidEmail' : 'required';
      }
      setFields(next);
      return;
    }
    setFields({});
    setBusy(true);
    const outcome = await session.signIn(parsed.data.email, parsed.data.password);
    setBusy(false);
    if (outcome) setError(t(`errors.${outcome}`));
  }

  const fieldError = (name: string) => (fields[name] ? t(`errors.${fields[name]}`) : undefined);
  return (
    <AuthCard title={t('signIn.title')} intro={t('signIn.intro')}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <TextField
          name="email"
          type="email"
          autoComplete="email"
          label={t('fields.email')}
          error={fieldError('email')}
        />
        <TextField
          name="password"
          type="password"
          autoComplete="current-password"
          label={t('fields.password')}
          error={fieldError('password')}
        />
        <SubmitButton label={t('signIn.submit')} pending={t('signIn.pending')} busy={busy} />
      </form>
      <button
        type="button"
        className={linkButton}
        onClick={() => void openExternal(`${config.webUrl}/recuperar-password`)}
      >
        {tm('forgotOnWeb')}
      </button>
      {/* O registo faz-se na web (Turnstile, ADR-016); depois entra-se aqui. */}
      <p className="text-body-sm text-fg-muted">
        {t('signIn.noAccount')}{' '}
        <button
          type="button"
          className={linkButton}
          onClick={() => void openExternal(`${config.webUrl}/criar-conta`)}
        >
          {t('signIn.createAccount')}
        </button>
      </p>
    </AuthCard>
  );
}

/** Código de 6 dígitos (o mesmo esquema da API). */
function CodeField({ error }: { error: string | undefined }) {
  const t = useTranslations('auth');
  return (
    <TextField
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      label={t('fields.code')}
      error={error ? t(`errors.${error}`) : undefined}
    />
  );
}

function VerifyForm() {
  const t = useTranslations('auth');
  const session = useSession();
  const [codeError, setCodeError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const code = totpCodeSchema.safeParse(text(event.currentTarget, 'code'));
    setCodeError(code.success ? undefined : 'codeFormat');
    if (!code.success) return;
    setBusy(true);
    const outcome = await session.verifyCode(code.data);
    setBusy(false);
    if (outcome) setError(t(`errors.${outcome}`));
  }

  return (
    <AuthCard title={t('verify.title')} intro={t('verify.intro')}>
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
        {error && <FormMessage tone="error">{error}</FormMessage>}
        <CodeField error={codeError} />
        <SubmitButton label={t('verify.submit')} pending={t('verify.pending')} busy={busy} />
      </form>
      <button type="button" className={linkButton} onClick={() => void session.signOut()}>
        {t('verify.otherAccount')}
      </button>
    </AuthCard>
  );
}

/** Ativação obrigatória do MFA: no computador, o código QR lê-se com o telemóvel. */
function EnrollForm() {
  const t = useTranslations('mfaSetup');
  const ta = useTranslations('auth');
  const session = useSession();
  const [enrollment, setEnrollment] = useState<TotpEnrollment>();
  const [codeError, setCodeError] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function start() {
    setError(undefined);
    setBusy(true);
    const result = await session.startEnroll();
    setBusy(false);
    if (result.ok) setEnrollment(result.data);
    else setError(ta(`errors.${result.error}`));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enrollment) return;
    setError(undefined);
    const code = totpCodeSchema.safeParse(text(event.currentTarget, 'code'));
    setCodeError(code.success ? undefined : 'codeFormat');
    if (!code.success) return;
    setBusy(true);
    const outcome = await session.confirmEnroll(enrollment.factorId, code.data);
    setBusy(false);
    if (outcome) setError(ta(`errors.${outcome}`));
  }

  return (
    <AuthCard title={t('title')} intro={t('required')}>
      <p className="text-body-sm text-fg">{t('intro')}</p>
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {!enrollment ? (
        <Button onClick={() => void start()} disabled={busy}>
          {busy ? t('pending') : t('start')}
        </Button>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-4">
          <p className="text-body-sm text-fg">{t('step1')}</p>
          <img
            src={enrollment.qrCode}
            alt={t('qrAlt')}
            width={192}
            height={192}
            className="self-center rounded-md bg-white p-2"
          />
          <p className="text-caption text-fg-muted">{t('secret')}</p>
          <code className="self-start rounded bg-canvas-subtle px-2 py-1 text-body-sm break-all text-fg select-all">
            {enrollment.secret}
          </code>
          <p className="text-body-sm text-fg">{t('step2')}</p>
          <CodeField error={codeError} />
          <SubmitButton label={t('verify')} pending={t('verifying')} busy={busy} />
        </form>
      )}
      <button type="button" className={linkButton} onClick={() => void session.signOut()}>
        {ta('verify.otherAccount')}
      </button>
    </AuthCard>
  );
}

/** Rota /perfil: dados da conta (sem sessão, vai para /entrar). */
export function ProfilePage() {
  const session = useSession();
  if (session.status === 'loading') return null;
  if (session.status !== 'signedIn') return <Navigate to="/entrar" />;
  return <Account />;
}

function Account() {
  const t = useTranslations();
  const api = useApi();
  const locale = useLocale();
  const session = useSession();
  const me = useQuery({ queryKey: ['me', locale], queryFn: () => api.me.get() });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 className="font-heading text-h3 text-fg">{t('account.title')}</h1>
      {me.isPending ? (
        <LoadingState label={t('states.loading')} />
      ) : me.isError ? (
        <LoadError error={me.error} onRetry={() => void me.refetch()} />
      ) : (
        <AccountDetails me={me.data} />
      )}
      <Button variant="secondary" className="self-start" onClick={() => void session.signOut()}>
        {t('account.signOut')}
      </Button>
    </div>
  );
}

function AccountDetails({ me }: { me: Me }) {
  const t = useTranslations('account');
  const tm = useTranslations('mobile');
  const mfaOn = me.mfa.aal === 'aal2';
  const Shield = mfaOn ? ShieldCheck : ShieldAlert;
  return (
    <>
      <section className="rounded-xl bg-card p-6 shadow-sm">
        <h2 className="font-heading text-h4 text-fg">{me.profile.displayName ?? t('noName')}</h2>
        {me.profile.municipality && (
          <p className="text-body-sm text-fg-muted">{me.profile.municipality.name}</p>
        )}
        {me.roles.length > 0 && (
          <>
            <h3 className="mt-4 font-heading text-h6 text-fg">{t('roles')}</h3>
            <ul className="mt-1 text-body-sm text-fg">
              {me.roles.map((r) => (
                <li key={`${r.role}-${r.scopeRegion ?? ''}-${r.scopeMunicipality ?? ''}`}>
                  {t(`role.${r.role}`)}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm">
        <h2 className="font-heading text-h6 text-fg">{t('security.title')}</h2>
        <p className="flex items-center gap-2 text-body-sm text-fg">
          <Shield aria-hidden className={mfaOn ? 'size-5 text-positive' : 'size-5 text-caution'} />
          {mfaOn ? t('security.mfaOn') : t('security.mfaOff')}
        </p>
        {me.mfa.required && !mfaOn && (
          <p className="text-body-sm text-fg-muted">{t('security.mfaRequired')}</p>
        )}
        <button
          type="button"
          className={linkButton}
          onClick={() => void openExternal(`${config.webUrl}/perfil`)}
        >
          {tm('manageOnWeb')}
        </button>
      </section>
    </>
  );
}
