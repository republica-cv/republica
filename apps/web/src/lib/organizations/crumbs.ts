import 'server-only';
import type { OrganizationDetail } from '@republica/validation';
import { getTranslations } from 'next-intl/server';
import { organizationPath, ORGANIZATIONS_PATH } from './paths';

/**
 * O início do caminho de uma página dentro de uma organização: «Organizações › <nome>». Sem
 * resposta da API, só «Organizações» (e o nome fica por mostrar).
 */
export async function organizationCrumbs(organization: OrganizationDetail | 'error', slug: string) {
  const t = await getTranslations('organizations');
  const name = organization === 'error' ? null : organization.name;
  return {
    name,
    crumbs: [
      { label: t('title'), href: ORGANIZATIONS_PATH },
      ...(name ? [{ label: name, href: organizationPath(slug) }] : []),
    ],
  };
}
