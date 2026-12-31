import { formatDate } from '@republica/localization';
import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { accentStyle } from '@/lib/console/accent';
import {
  canManage,
  canManageConsultations,
  canManageDocuments,
  canManageEvents,
  canManageFinance,
  canManageMembers,
  canManagePolls,
  canManagePosts,
  canWriteProposals,
  loadOrganization,
} from '@/lib/console/load';

export async function generateMetadata({ params }: PageProps<'/[slug]'>): Promise<Metadata> {
  const org = await loadOrganization((await params).slug);
  return { title: org?.name ?? (await getTranslations('console.nav'))('overview') };
}

/** Início de uma organização: o essencial e o que a pessoa pode fazer aqui. */
export default async function OrganizationPage({ params }: PageProps<'/[slug]'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  const t = await getTranslations();
  const locale = await getLocale();
  const rows = [
    [t('console.overview.kind'), t(`console.kind.${org.kind}`)],
    [t('console.overview.status'), t(`console.status.${org.status}`)],
    [t('console.overview.plan'), t(`console.plan.${org.plan}`)],
    ...(org.verifiedAt
      ? [[t('console.overview.verifiedAt'), formatDate(org.verifiedAt, locale) ?? '']]
      : []),
    [t('console.overview.roles'), org.roles.map((r) => t(`account.role.${r}`)).join(', ')],
  ];
  const links = [
    ...(canManageMembers(org)
      ? [{ href: `/${org.slug}/membros`, label: t('console.overview.membersLink') }]
      : []),
    ...(canWriteProposals(org)
      ? [
          {
            href: `/${org.slug}/propostas`,
            // Quem só escreve (os filiados) e quem revê e publica (a direção e os editores).
            label: org.permissions.includes('proposal:publish')
              ? t('console.overview.proposalsLink')
              : t('console.overview.proposalsMemberLink'),
          },
        ]
      : []),
    ...(canManagePosts(org)
      ? [{ href: `/${org.slug}/noticias`, label: t('console.overview.postsLink') }]
      : []),
    ...(canManageDocuments(org)
      ? [{ href: `/${org.slug}/documentos`, label: t('console.overview.documentsLink') }]
      : []),
    ...(canManageEvents(org)
      ? [{ href: `/${org.slug}/eventos`, label: t('console.overview.eventsLink') }]
      : []),
    ...(canManagePolls(org)
      ? [{ href: `/${org.slug}/sondagens`, label: t('console.overview.pollsLink') }]
      : []),
    ...(canManageConsultations(org)
      ? [{ href: `/${org.slug}/consultas`, label: t('console.overview.consultationsLink') }]
      : []),
    ...(canManageFinance(org)
      ? [{ href: `/${org.slug}/tesouraria`, label: t('console.overview.financeLink') }]
      : []),
    ...(canManage(org)
      ? [
          { href: `/${org.slug}/perfil`, label: t('console.overview.profileLink') },
          { href: `/${org.slug}/equipa`, label: t('console.overview.teamLink') },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6" style={accentStyle(org.accentColor)}>
      <h1 className="org-text font-heading text-h2">{org.name}</h1>
      <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-line bg-card p-5 tablet:grid-cols-[max-content_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-body-sm font-semibold text-fg">{label}</dt>
            <dd className="text-body-sm text-fg-muted">{value}</dd>
          </div>
        ))}
      </dl>
      {links.length > 0 && (
        <section aria-labelledby="proximos" className="flex flex-col gap-3">
          <h2 id="proximos" className="font-heading text-h5 text-fg">
            {t('console.overview.next')}
          </h2>
          <ul className="flex flex-col gap-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-3 text-body-sm font-semibold text-fg hover:border-fg-muted"
                >
                  {l.label}
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-fg-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
