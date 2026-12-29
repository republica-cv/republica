import { Button, buttonVariants, Card, ErrorState } from '@republica/ui';
import { Laptop, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { privateMetadata } from '@/components/auth/auth-card';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { revokeOtherSessionsAction, revokeSessionAction, signOutAction } from '@/lib/auth/actions';
import { authedApi, requireMe } from '@/lib/auth/server';
import { formatDate } from '@republica/localization/format';
import { describeUserAgent } from '@/lib/user-agent';
import { ORGANIZATIONS_PATH, sectionPath, webPath } from '@republica/deep-links';

export async function generateMetadata({ params }: PageProps<'/[locale]/perfil'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'account' });
  return privateMetadata(t('title'));
}

export default async function ProfilePage({ params }: PageProps<'/[locale]/perfil'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await requireMe(locale, '/perfil');
  const t = await getTranslations('account');
  const api = await authedApi(locale);
  const sessions = await load(async () => (await api.me.sessions.list()).data);
  const saved = await load(async () => (await api.me.saved.list()).data);
  const organizations = await load(async () => (await api.me.organizations()).data);
  const tm = await getTranslations('membership');
  const tn = await getTranslations('notifications');
  const ts = await getTranslations('saved');
  const mfaOn = me.mfa.aal === 'aal2';
  const others = sessions.ok ? sessions.data.filter((s) => !s.current).length : 0;

  return (
    <PageShell>
      <PageHeader title={me.profile.displayName ?? t('noName')} crumbs={[{ label: t('title') }]}>
        {me.profile.municipality && (
          <p className="text-body-sm text-fg-muted">{me.profile.municipality.name}</p>
        )}
      </PageHeader>

      <div className="grid gap-6 desktop:grid-cols-2">
        <Card className="p-5">
          <section aria-labelledby="sec-roles" className="flex flex-col gap-3">
            <h2 id="sec-roles" className="font-heading text-h5 text-fg">
              {t('roles')}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {me.roles.map((r) => (
                <li
                  key={`${r.role}-${r.scopeRegion ?? ''}-${r.scopeMunicipality ?? ''}`}
                  className="rounded-full bg-canvas-subtle px-3 py-1 text-caption text-fg"
                >
                  {t(`role.${r.role}`)}
                </li>
              ))}
            </ul>
          </section>
        </Card>

        <Card className="p-5">
          <section aria-labelledby="sec-notifications" className="flex flex-col gap-3">
            <h2 id="sec-notifications" className="font-heading text-h5 text-fg">
              {tn('title')}
            </h2>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/notificacoes"
                className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
              >
                {tn('title')}
              </Link>
              <Link
                href="/perfil/notificacoes"
                className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2"
              >
                {tn('preferencesLink')}
              </Link>
            </div>
          </section>
        </Card>

        <Card className="p-5">
          <section aria-labelledby="sec-organizations" className="flex flex-col gap-3">
            <header className="flex flex-col gap-1">
              <h2 id="sec-organizations" className="font-heading text-h5 text-fg">
                {tm('mine.title')}
              </h2>
              <p className="text-caption text-fg-muted">{tm('mine.intro')}</p>
            </header>
            {!organizations.ok ? (
              <ErrorState message={tm('errors.unavailable')} />
            ) : organizations.data.length === 0 ? (
              <p className="text-body-sm text-fg">{tm('mine.empty')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {organizations.data.map(({ organization, kind, status }) => (
                  <li
                    key={organization.slug}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm"
                  >
                    <Link
                      href={sectionPath('membership', organization.slug)}
                      className="font-semibold text-link underline underline-offset-2"
                    >
                      {organization.name}
                    </Link>
                    <span className="text-caption text-fg-muted">
                      {kind === 'supporter'
                        ? tm('mine.supporter')
                        : status === 'pending'
                          ? tm('mine.pending')
                          : tm('mine.member')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href={ORGANIZATIONS_PATH}
              className="inline-flex min-h-11 items-center self-start text-body-sm font-semibold text-link underline underline-offset-2"
            >
              {tm('mine.explore')}
            </Link>
          </section>
        </Card>

        <Card className="p-5">
          <section aria-labelledby="sec-security" className="flex flex-col gap-3">
            <h2 id="sec-security" className="font-heading text-h5 text-fg">
              {t('security.title')}
            </h2>
            <p className="flex items-center gap-2 text-body-sm text-fg">
              {mfaOn ? (
                <ShieldCheck aria-hidden className="size-5 text-positive" />
              ) : (
                <ShieldAlert aria-hidden className="size-5 text-caution" />
              )}
              {mfaOn ? t('security.mfaOn') : t('security.mfaOff')}
            </p>
            {me.mfa.required && !mfaOn && (
              <p className="rounded-md bg-caution/10 p-3 text-body-sm text-fg">
                {t('security.mfaRequired')}
              </p>
            )}
            <Link
              href="/perfil/seguranca"
              className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
            >
              {t('security.manage')}
            </Link>
          </section>
        </Card>
      </div>

      <Card className="p-5">
        <section aria-labelledby="sec-sessions" className="flex flex-col gap-3">
          <h2 id="sec-sessions" className="font-heading text-h5 text-fg">
            {t('sessions.title')}
          </h2>
          <p className="text-body-sm text-fg-muted">{t('sessions.intro')}</p>
          {!sessions.ok ? (
            <ErrorState message={t('sessions.error')} />
          ) : (
            <ul className="divide-y divide-line">
              {sessions.data.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start gap-3">
                    <Laptop aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-muted" />
                    <div className="flex flex-col gap-0.5">
                      <p className="text-body-sm font-semibold text-fg">
                        {s.device?.name ??
                          describeUserAgent(s.userAgent) ??
                          t('sessions.unknownDevice')}
                        {s.current && (
                          <span className="ml-2 rounded-full bg-positive/10 px-2 py-0.5 text-caption text-positive">
                            {t('sessions.current')}
                          </span>
                        )}
                      </p>
                      <p className="text-caption text-fg-muted">
                        {t('sessions.lastActive', {
                          date: formatDate(s.lastActiveAt, locale) ?? '',
                        })}
                        {s.aal === 'aal2' && ` · ${t('sessions.mfa')}`}
                      </p>
                    </div>
                  </div>
                  <form action={revokeSessionAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="current" value={String(s.current)} />
                    <Button type="submit" size="sm" variant="ghost">
                      {t('sessions.revoke')}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {sessions.ok && others === 0 && (
            <p className="text-caption text-fg-muted">{t('sessions.empty')}</p>
          )}
          {others > 0 && (
            <form action={revokeOtherSessionsAction}>
              <input type="hidden" name="locale" value={locale} />
              <Button type="submit" variant="secondary" size="sm">
                {t('sessions.revokeOthers')}
              </Button>
            </form>
          )}
        </section>
      </Card>

      <Card className="p-5">
        <section aria-labelledby="sec-guardados" className="flex flex-col gap-3">
          <h2 id="sec-guardados" className="font-heading text-h5 text-fg">
            {ts('title')}
          </h2>
          {!saved.ok ? (
            <ErrorState message={ts('unavailable')} />
          ) : saved.data.length === 0 ? (
            <p className="text-body-sm text-fg-muted">{ts('empty')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {saved.data.map((item) => (
                <li key={`${item.targetType}:${item.targetId}`} className="text-body-sm">
                  {item.targetType === 'proposal' ? (
                    <Link
                      href={webPath({ kind: 'proposal', slug: item.slug })}
                      className="text-link underline"
                    >
                      {item.title}
                    </Link>
                  ) : item.targetType === 'document' ? (
                    <Link
                      href={webPath({ kind: 'document', slug: item.slug })}
                      className="text-link underline"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </Card>

      <form action={signOutAction}>
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" variant="ghost">
          <LogOut aria-hidden />
          {t('signOut')}
        </Button>
      </form>
    </PageShell>
  );
}
