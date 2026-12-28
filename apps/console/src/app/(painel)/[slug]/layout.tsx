import { ErrorState } from '@republica/ui';
import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { OrgNav } from '@/components/org-nav';
import { accentStyle } from '@/lib/console/accent';
import { canManage, isWritable, loadOrganization, loadOrganizations } from '@/lib/console/load';

/** Uma organização: identidade (com a cor dela), navegação e aviso se estiver inativa. */
export default async function OrganizationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations('console');
  const org = await loadOrganization(slug);
  if (!org) return <ErrorState message={t('errors.load')} />;
  const several = ((await loadOrganizations()) ?? []).length > 1;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 desktop:flex-row">
      <aside
        className="flex flex-col gap-4 desktop:w-64 desktop:shrink-0"
        style={accentStyle(org.accentColor)}
      >
        <div className="org-band flex flex-col gap-1 rounded-lg p-4">
          <p className="text-caption">{t(`kind.${org.kind}`)}</p>
          <p className="font-heading text-h5 font-semibold">{org.name}</p>
          {org.acronym && <p className="text-body-sm">{org.acronym}</p>}
        </div>
        <OrgNav slug={org.slug} manage={canManage(org)} />
        {several && (
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-body-sm text-fg-muted hover:bg-fg/5"
          >
            <ArrowLeftRight aria-hidden className="size-4" />
            {t('nav.switch')}
          </Link>
        )}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        {!isWritable(org) && (
          <div role="status" className="flex flex-col gap-1 rounded-md bg-caution/10 p-4">
            <p className="text-body-sm text-fg">
              {org.status === 'requested'
                ? t('requested')
                : t('readOnly', { status: t(`status.${org.status}`).toLowerCase() })}
            </p>
            {org.statusReason && (
              <p className="text-body-sm text-fg">{t('reason', { reason: org.statusReason })}</p>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
