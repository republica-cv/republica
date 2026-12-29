import 'server-only';
import type { OrganizationSection } from '@republica/validation';
import { notFound } from 'next/navigation';
import { loadOrganization } from './data';

/**
 * As páginas de uma secção (propostas, notícias, agenda…) só existem nas organizações que a
 * têm (a API diz quais; por agora, só a n.º 1). Outra organização ou uma que não existe: 404.
 * Se a API não responder, a página segue e mostra o estado de erro do seu conteúdo.
 */
export async function requireSection(locale: string, org: string, section: OrganizationSection) {
  const organization = await loadOrganization(locale, org);
  if (!organization) notFound();
  if (organization !== 'error' && !organization.sections.includes(section)) notFound();
  return organization;
}
