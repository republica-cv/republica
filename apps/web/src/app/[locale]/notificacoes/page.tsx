import { formatDate } from '@republica/localization/format';
import {
  Button,
  buttonVariants,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FormMessage,
} from '@republica/ui';
import type { Notification } from '@republica/validation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { privateMetadata } from '@/components/auth/auth-card';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi, requireMe } from '@/lib/auth/server';
import { markAllReadAction, openNotificationAction } from '@/lib/notifications/actions';
import { notificationHref, notificationTextKey } from '@/lib/notifications/present';
import { searchParam } from '@/lib/seo';

export async function generateMetadata({ params }: PageProps<'/[locale]/notificacoes'>) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'notifications' });
  return privateMetadata(t('title'));
}

/**
 * Notificações (entrega 2.5): mais recentes primeiro; abrir marca como lida e segue para
 * o conteúdo. O texto traduz-se aqui pelo tipo, no idioma de quem lê.
 */
export default async function NotificationsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/notificacoes'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireMe(locale, '/notificacoes');
  const t = await getTranslations('notifications');
  const tReasons = await getTranslations('comments.categories');
  const query = await searchParams;
  const cursor = searchParam(query, 'cursor');
  const api = await authedApi(locale);
  const page = await load(() =>
    api.me.notifications.list({ limit: 30, ...(cursor && { cursor }) }),
  );

  const textOf = (n: Notification) =>
    t(notificationTextKey(n), {
      name: n.data.actorName ?? t('someone'),
      proposal: n.data.proposalTitle ?? n.data.debateTitle ?? '',
      debate: n.data.debateTitle ?? '',
      group: n.data.groupName ?? '',
      event: n.data.eventTitle ?? '',
      opportunity: n.data.opportunityTitle ?? '',
      organization: n.data.organizationName ?? '',
      note: n.data.note ?? '',
      reason: n.data.reason && tReasons.has(n.data.reason) ? tReasons(n.data.reason) : '',
    });
  const hasUnread = page.ok && page.data.data.some((n) => !n.readAt);

  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <div className="flex flex-wrap items-center gap-3">
          {hasUnread && (
            <form action={markAllReadAction}>
              <input type="hidden" name="locale" value={locale} />
              <Button type="submit" size="sm" variant="secondary">
                {t('markAll')}
              </Button>
            </form>
          )}
          <Link
            href="/perfil/notificacoes"
            className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2"
          >
            {t('preferencesLink')}
          </Link>
        </div>
      </PageHeader>
      {searchParam(query, 'lidas') && <FormMessage tone="success">{t('markedAll')}</FormMessage>}

      <Card className="px-5">
        {!page.ok ? (
          <ErrorState message={t('error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t('empty')} />
        ) : (
          <ul aria-label={t('title')} className="divide-y divide-line">
            {page.data.data.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className={cn('text-body text-fg', !n.readAt && 'font-semibold')}>
                    {!n.readAt && <span className="sr-only">{t('unread')}: </span>}
                    {textOf(n)}
                  </p>
                  <time dateTime={n.createdAt} className="text-caption text-fg-muted">
                    {formatDate(n.createdAt, locale)}
                  </time>
                </div>
                <form action={openNotificationAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="href" value={notificationHref(n)} />
                  <Button type="submit" size="sm" variant={n.readAt ? 'ghost' : 'secondary'}>
                    {t('open')}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && page.data.nextCursor && (
        <div>
          <Link
            href={`/notificacoes?cursor=${encodeURIComponent(page.data.nextCursor)}`}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('more')}
          </Link>
        </div>
      )}
    </PageShell>
  );
}
