import { accentVariables } from '@republica/design-system';
import { Card } from '@republica/ui';
import type { Organization } from '@republica/validation';
import { getTranslations } from 'next-intl/server';
import type { CSSProperties } from 'react';
import { Link } from '@/i18n/navigation';
import { organizationPath } from '@/lib/organizations/paths';
import { OrganizationSymbol } from './symbol';

/** Uma organização numa lista: a faixa e o nome com a cor dela (tons acessíveis). */
export async function OrganizationCard({
  org,
  level = 3,
}: {
  org: Organization;
  /** Nível do título (o da secção onde a lista está, mais um). */
  level?: 3 | 4;
}) {
  const t = await getTranslations('organizations');
  const Heading = level === 4 ? 'h4' : 'h3';
  return (
    <li style={accentVariables(org.accentColor) as CSSProperties | undefined}>
      <Card className="flex h-full overflow-hidden">
        <span aria-hidden className="org-band w-2 shrink-0" />
        <OrganizationSymbol org={org} className="mt-5 ml-5" />
        <div className="flex min-w-0 flex-col gap-2 p-5">
          <Heading className="font-heading text-h6">
            <Link href={organizationPath(org.slug)} className="org-text hover:underline">
              {org.name}
            </Link>
          </Heading>
          <p className="text-body-sm text-fg-muted">
            {[t(`kind.${org.kind}`), org.acronym].filter(Boolean).join(' · ')}
          </p>
          {org.description && (
            <p className="line-clamp-3 text-body-sm text-fg">{org.description}</p>
          )}
        </div>
      </Card>
    </li>
  );
}
