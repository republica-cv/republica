import { ApiClientError } from '@republica/api-client';
import { Card, ErrorState } from '@republica/ui';
import { slugSchema, type Group } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DebateForm } from '@/components/agora/forms';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ClientMessages } from '@/i18n/client-messages';
import { Link } from '@/i18n/navigation';
import { groupPath } from '@/lib/agora/paths';
import { authedApi, requireMe } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { searchParam } from '@/lib/seo';

const PATH = '/agora/debates/novo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/debates/novo'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agora.form' });
  return { title: t('title'), robots: { index: false } };
}

/** O grupo do URL (`?grupo=`), se existe; 'error' se a API falhou. */
async function loadGroup(locale: string, slug: string | undefined) {
  if (!slug || !slugSchema.safeParse(slug).success) return null;
  try {
    return await (await authedApi(locale)).groups.get(slug);
  } catch (e) {
    return e instanceof ApiClientError && e.status === 404 ? null : ('error' as const);
  }
}

/**
 * Abrir um debate (entrega 2.8b): qualquer conta. Vindo de um grupo (`?grupo=`), o debate
 * fica nesse grupo, se a pessoa fizer parte dele (a API confirma). Só com a flag `agora`.
 */
export default async function NewDebatePage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/debates/novo'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const groupSlug = searchParam(await searchParams, 'grupo');
  await requireMe(locale, groupSlug ? `${PATH}?grupo=${encodeURIComponent(groupSlug)}` : PATH);
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');
  const group: Group | 'error' | null = await loadGroup(locale, groupSlug);

  return (
    <PageShell>
      <PageHeader
        title={t('form.title')}
        intro={t('form.intro')}
        crumbs={[
          { label: tNav('agora'), href: '/agora' },
          { label: t('debates.title'), href: '/agora/debates' },
          { label: t('form.title') },
        ]}
      >
        <p className="max-w-3xl text-body-sm text-fg-muted">
          {t.rich('rules', {
            rules: (chunks) => (
              <Link href="/termos" className="text-link underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </PageHeader>

      <Card className="max-w-3xl p-5">
        {group === 'error' ? (
          <ErrorState message={t('errors.unavailable')} />
        ) : group && !group.me?.member ? (
          <p className="text-body text-fg">
            {t.rich('form.notMemberOfGroup', {
              name: group.name,
              link: (chunks) => (
                <Link
                  href={groupPath(group.slug)}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        ) : (
          <ClientMessages namespaces={['agora']}>
            <DebateForm group={group ? { id: group.id, name: group.name } : null} />
          </ClientMessages>
        )}
      </Card>
    </PageShell>
  );
}
