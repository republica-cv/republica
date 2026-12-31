import 'server-only';
import { FIRST_ORGANIZATION_SLUG, sectionPath } from '@republica/deep-links';
import { PUBLIC_PROPOSAL_STATUSES, type ProposalStatus } from '@republica/validation';
import { config } from '../config';

/**
 * Ligações para o conteúdo na página pública da organização (só quando já é visível). Por
 * agora, só o Movimento Libertário tem as secções de conteúdo na página dele; as outras
 * organizações ganham-nas na 3B.8c-3, e até lá não há ligação.
 */
export function publicContentUrl(slug: string) {
  const at = (path: string) =>
    slug === FIRST_ORGANIZATION_SLUG ? `${config.webUrl}${path}` : null;
  return {
    proposal: (p: { slug: string; status: ProposalStatus; publishedAt: string | null }) =>
      p.publishedAt && (PUBLIC_PROPOSAL_STATUSES as readonly string[]).includes(p.status)
        ? at(`${sectionPath('proposals', slug)}/${p.slug}`)
        : null,
    post: (p: { slug: string; type: 'news' | 'article'; status: string }) =>
      p.status === 'published'
        ? at(`${sectionPath(p.type === 'news' ? 'news' : 'articles', slug)}/${p.slug}`)
        : null,
    document: (d: { slug: string; status: string }) =>
      d.status === 'published' ? at(`${sectionPath('documents', slug)}/${d.slug}`) : null,
  };
}
