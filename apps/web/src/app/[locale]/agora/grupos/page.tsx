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
import { authedApi, getMe } from '@/lib/auth/server';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { sectionPath } from '@republica/deep-links';

const PATH = '/agora/grupos';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/grupos'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agora.groups' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Grupos da Ágora (entrega 2.8b): de qualquer tema, criados por membros; qualquer conta
 * entra e sai. Sem cache (mostra os grupos de que faço parte). Só com a flag `agora`.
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
  const [me, page] = await Promise.all([
    getMe(locale),
    load(async () =>
      (await authedApi(locale)).groups.list({ limit: 12, ...(cursor && { cursor }) }),
    ),
  ]);
  // Sem sessão, o botão leva a entrar; com sessão sem permissão, explica-se como ser membro.
  const canCreate = !me || me.permissions.includes('group:create');

  return (
    <PageShell>
      <PageHeader
        title={t('groups.title')}
        intro={t('groups.intro')}
        crumbs={[{ label: tNav('agora'), href: '/agora' }, { label: t('groups.title') }]}
      >
        {canCreate ? (
          <div>
            <Link href="/agora/grupos/novo" className={buttonVariants({ className: 'gap-2' })}>
              <UsersRound aria-hidden className="size-4" />
              {t('createGroup')}
            </Link>
          </div>
        ) : (
          <p className="max-w-3xl text-body-sm text-fg">
            {t.rich('groups.membersOnly', {
              link: (chunks) => (
                <Link
                  href={sectionPath('membership')}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        )}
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
