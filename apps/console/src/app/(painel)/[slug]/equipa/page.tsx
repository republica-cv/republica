import { formatDate } from '@republica/localization';
import { ErrorState } from '@republica/ui';
import type { TeamMember } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { AddTeamMemberForm, RemoveGrantForm } from '@/components/team';
import { getMe, authedApi } from '@/lib/auth/server';
import { addTeamMemberAction, removeTeamMemberAction } from '@/lib/console/actions';
import { canManage, isWritable, loadOrganization } from '@/lib/console/load';
import { loadTerritory } from '@/lib/console/participation-load';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('console.team');
  return { title: t('title') };
}

/** A equipa da organização: quem tem papel neste painel (só a direção a vê e muda). */
export default async function TeamPage({ params }: PageProps<'/[slug]/equipa'>) {
  const org = await loadOrganization((await params).slug);
  if (!org) return null; // o layout já mostra o erro
  if (!canManage(org)) notFound();
  const t = await getTranslations();
  const locale = await getLocale();
  const me = await getMe();
  const team: TeamMember[] | null = await (
    await authedApi()
  ).console.team
    .list(org.slug)
    .then((r) => r.data)
    .catch(() => null);
  const admins = team?.filter((m) => m.role === 'ORG_ADMIN').length ?? 0;
  // Ilhas e concelhos: o território da coordenação (3B.8c-4).
  const territory = isWritable(org) ? await loadTerritory() : { regions: [] };
  const writable = isWritable(org);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-h2 text-fg">{t('console.team.title')}</h1>
        <p className="text-body text-fg-muted">{t('console.team.intro')}</p>
      </header>

      {team === null ? (
        <ErrorState message={t('console.errors.load')} />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-card">
          {team.map((m) => {
            const name = m.displayName ?? t('console.user.noName');
            const role = t.has(`console.team.roleNames.${m.role}`)
              ? t(`console.team.roleNames.${m.role}`)
              : t(`account.role.${m.role}`);
            // A coordenação mostra o território (a ilha ou o concelho).
            const place = m.municipality?.name ?? m.region?.name;
            const self = m.userId === me?.id;
            const last = m.role === 'ORG_ADMIN' && admins <= 1;
            return (
              <li key={m.grantId} className="flex flex-wrap items-center gap-3 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-body font-semibold text-fg">
                    {name}{' '}
                    {self && (
                      <span className="font-normal text-fg-muted">{t('console.team.you')}</span>
                    )}
                  </p>
                  <p className="text-body-sm text-fg-muted">
                    {place ? `${role} · ${place}` : role} · {t('console.team.since')}{' '}
                    {formatDate(m.grantedAt, locale)}
                  </p>
                </div>
                {writable &&
                  (last ? (
                    <p className="text-caption text-fg-muted">{t('console.team.lastAdmin')}</p>
                  ) : (
                    <RemoveGrantForm
                      slug={org.slug}
                      grantId={m.grantId}
                      self={self}
                      label={t('console.team.removeLabel', {
                        role: place ? `${role} (${place})` : role,
                        name,
                      })}
                      action={removeTeamMemberAction}
                    />
                  ))}
              </li>
            );
          })}
        </ul>
      )}

      {writable && (
        <AddTeamMemberForm slug={org.slug} action={addTeamMemberAction} territory={territory} />
      )}
    </div>
  );
}
