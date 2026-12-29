import { buttonVariants, EmptyState, ErrorState } from '@republica/ui';
import { UsersRound } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GroupItem } from '@/components/agora/items';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { CursorPagination } from '@/components/content/pagination';
import { Link } from '@/i18n/navigation';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';

const PATH = '/agora/grupos';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/grupos'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agora.groups' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Grupos da Ágora global (entrega 2.8b): de qualquer tema; qualquer conta cria, entra e sai
 * (desde 2026-12-29). Sem cache (mostra os grupos de que faço parte). Só com a flag `agora`.
 */
export default async function GroupsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/grupos'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'agora')) notFound();
  const t = await getTranslations('agora');
  const tNav = await getTranslations('nav');
  const cursor = searchParam(await searchParams, 'cursor');
  const page = await load(async () =>
    (await authedApi(locale)).groups.list({ limit: 12, ...(cursor && { cursor }) }),
  );
  return (
    <PageShell>
      <PageHeader
        title={t('groups.title')}
        intro={t('groups.intro')}
        crumbs={[{ label: tNav('agora'), href: '/agora' }, { label: t('groups.title') }]}
      >
        {/* Qualquer conta cria grupos (Ágora global); sem sessão, o botão leva a entrar. */}
        <div>
          <Link href="/agora/grupos/novo" className={buttonVariants({ className: 'gap-2' })}>
            <UsersRound aria-hidden className="size-4" />
            {t('createGroup')}
          </Link>
        </div>
      </PageHeader>

      {!page.ok ? (
        <ErrorState message={t('groups.error')} />
      ) : page.data.data.length === 0 ? (
        <EmptyState message={t('groups.empty')} />
      ) : (
        <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
          {page.data.data.map((g) => (
            <li key={g.id}>
              <GroupItem group={g} headingLevel={2} />
            </li>
          ))}
        </ul>
      )}
      {page.ok && (
        <CursorPagination
          path={PATH}
          filters={{}}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}
