import { buttonVariants, EmptyState, ErrorState } from '@republica/ui';
import { ChevronRight, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { accentStyle } from '@/lib/console/accent';
import { loadOrganizations } from '@/lib/console/load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.select');
  return { title: t('title') };
}

/** As organizações onde a pessoa tem papel. Com uma só, entra diretamente nela. */
export default async function SelectOrganizationPage() {
  const t = await getTranslations();
  const organizations = await loadOrganizations();
  if (organizations?.length === 1 && organizations[0]) redirect(`/${organizations[0].slug}`);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h2 text-fg">{t('console.select.title')}</h1>
          {organizations && organizations.length > 0 && (
            <p className="text-body text-fg-muted">{t('console.select.intro')}</p>
          )}
        </div>
        <Link href="/registar" className={buttonVariants({ variant: 'secondary' })}>
          <Plus aria-hidden />
          {t('console.register.link')}
        </Link>
      </header>
      {organizations === null ? (
        <ErrorState message={t('console.select.error')} />
      ) : organizations.length === 0 ? (
        <EmptyState message={t('console.select.empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {organizations.map((org) => (
            <li key={org.slug} style={accentStyle(org.accentColor)}>
              <Link
                href={`/${org.slug}`}
                className="flex min-h-11 items-center gap-4 overflow-hidden rounded-lg border border-line bg-card hover:border-fg-muted"
              >
                <span aria-hidden className="org-band w-2 self-stretch" />
                <span className="flex flex-1 flex-col gap-1 py-4">
                  <span className="org-text font-heading text-h5 font-semibold">{org.name}</span>
                  <span className="text-body-sm text-fg-muted">
                    {t(`console.kind.${org.kind}`)} · {t(`console.status.${org.status}`)}
                  </span>
                  <span className="text-caption text-fg-muted">
                    {t('console.select.roles', {
                      roles: org.roles.map((r) => t(`account.role.${r}`)).join(', '),
                    })}
                  </span>
                </span>
                <ChevronRight aria-hidden className="mr-4 size-5 text-fg-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
