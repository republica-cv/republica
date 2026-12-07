import { ApiClientError } from '@republica/api-client';
import { shareUrl } from '@republica/deep-links';
import { formatDate } from '@republica/localization/format';
import { ErrorState, FormMessage, SubmitButton } from '@republica/ui';
import { slugSchema, type Debate } from '@republica/validation';
import { Users } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { DebateActions } from '@/components/agora/debate-actions';
import { authorName } from '@/components/agora/items';
import { Comments } from '@/components/content/comments';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ShareButton } from '@/components/content/share-button';
import { ReportDetails } from '@/components/content/report';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { deleteDebateAction } from '@/lib/agora/actions';
import { debatePath, groupPath } from '@/lib/agora/paths';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';

/** O debate (uma vez por pedido); null se não existe. */
const loadDebate = cache(async (locale: string, slug: string): Promise<Debate | null | 'error'> => {
  if (!slugSchema.safeParse(slug).success) return null;
  try {
    return await (await authedApi(locale)).debates.get(slug);
  } catch (e) {
    return e instanceof ApiClientError && e.status === 404 ? null : 'error';
  }
});

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/debates/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const d = await loadDebate(locale, slug);
  const t = await getTranslations({ locale, namespace: 'agora.debates' });
  if (!d || d === 'error') return { title: t('title') };
  return {
    title: d.title,
    ...(d.status === 'visible' && { description: d.excerpt }),
    alternates: pageAlternates(debatePath(slug), locale, { translations: false }),
    // Ocultado ou apagado: a ligação mantém-se, mas não entra nos motores de busca.
    ...(d.status !== 'visible' && { robots: { index: false } }),
  };
}

/**
 * Um debate da Ágora (entrega 2.8b): texto, apoiar, seguir, denunciar, apagar (quem o abriu)
 * e comentários. Ocultado ou apagado mostra o aviso. Sem cache (estado pessoal).
 */
export default async function DebatePage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/debates/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const d = await loadDebate(locale, slug);
  if (!d) notFound();
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');
  const tReasons = await getTranslations('comments.categories');
  const query = await searchParams;
  const crumbs = [
    { label: tNav('agora'), href: '/agora' },
    { label: t('debates.title'), href: '/agora/debates' },
  ];

  if (d === 'error') {
    return (
      <PageShell>
        <PageHeader title={t('debates.title')} crumbs={crumbs} />
        <ErrorState message={t('debates.error')} />
      </PageShell>
    );
  }

  // A API só devolve `me` a quem tem sessão.
  const signedIn = d.me !== null;
  const visible = d.status === 'visible';
  const started = formatDate(d.createdAt, locale) ?? '';

  return (
    <PageShell>
      <PageHeader title={d.title} crumbs={[...crumbs, { label: d.title }]}>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
          <span>{t('debates.by', { name: await authorName(d.author) })}</span>
          {d.group && (
            <Link
              href={groupPath(d.group.slug)}
              className="inline-flex min-h-6 items-center gap-1 font-semibold text-link hover:underline"
            >
              <Users aria-hidden className="size-3.5" />
              {t('debates.inGroup', { name: d.group.name })}
            </Link>
          )}
          <time dateTime={d.createdAt}>{t('debates.started', { date: started })}</time>
        </p>
        <ClientMessages namespaces={['share']}>
          <ShareButton
            url={shareUrl(config.siteUrl, { kind: 'debate', slug: d.slug })}
            title={d.title}
          />
        </ClientMessages>
      </PageHeader>

      {searchParam(query, 'novo') === '1' && (
        <FormMessage tone="success">{t('debates.created')}</FormMessage>
      )}
      {searchParam(query, 'erro') === 'apagar' && (
        <FormMessage tone="error">{t('errors.unavailable')}</FormMessage>
      )}

      {!visible ? (
        <div className="flex flex-col gap-1 rounded-lg border border-line bg-card p-5">
          <p className="text-body text-fg">
            {d.status === 'hidden' ? t('debates.hidden') : t('debates.deleted')}
          </p>
          {d.status === 'hidden' && d.hiddenReason && (
            <p className="text-body-sm text-fg-muted">
              {t('debates.hiddenReason', { reason: tReasons(d.hiddenReason) })}
            </p>
          )}
        </div>
      ) : (
        <div className="flex max-w-3xl flex-col gap-6">
          <p className="whitespace-pre-line text-body text-fg">{d.body}</p>

          <ClientMessages namespaces={['agora', 'comments']}>
            <DebateActions
              debateId={d.id}
              signedIn={signedIn}
              initial={{
                endorsed: d.me?.endorsed ?? false,
                supportCount: d.supportCount,
                following: d.me?.following ?? false,
                followerCount: d.followerCount,
              }}
            />
            <div className="flex flex-wrap items-start gap-x-6">
              {signedIn && !d.me?.mine && (
                <ReportDetails
                  target={{ debateId: d.id }}
                  label={t('debate.report')}
                  title={t('debate.reportTitle')}
                />
              )}
              {d.me?.mine && (
                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-body-sm font-semibold text-link underline underline-offset-2">
                    {t('debate.delete')}
                  </summary>
                  <form action={deleteDebateAction} className="flex flex-col gap-2 py-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="debateId" value={d.id} />
                    <input type="hidden" name="slug" value={d.slug} />
                    <p className="text-body-sm text-fg">{t('debate.deleteConfirm')}</p>
                    <div>
                      <SubmitButton
                        size="sm"
                        variant="secondary"
                        label={t('debate.deleteYes')}
                        pending={t('debate.deleting')}
                      />
                    </div>
                  </form>
                </details>
              )}
            </div>
            <Comments slug={d.slug} debateId={d.id} />
          </ClientMessages>
        </div>
      )}
    </PageShell>
  );
}
