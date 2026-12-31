import { getTranslations } from 'next-intl/server';
import type { Row } from '../components/content-list';
import type { CmsApi, ContentPaths } from './actions';

/**
 * Converte as listas do CMS em linhas para o ecrã (textos já traduzidos), nos dois painéis:
 * cada um passa os caminhos das suas secções. Uma função por tipo, para o início do painel e
 * as páginas de lista.
 */

type ProposalPage = Awaited<ReturnType<CmsApi['proposals']['list']>>;
type PostPage = Awaited<ReturnType<CmsApi['posts']['list']>>;
type DocumentPage = Awaited<ReturnType<CmsApi['documents']['list']>>;

const date = (iso: string) =>
  new Intl.DateTimeFormat('pt-PT', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Atlantic/Cape_Verde',
  }).format(new Date(iso));

async function labels() {
  const t = await getTranslations();
  const sector = (s: string) =>
    t.has(`proposals.sector.${s}`) ? t(`proposals.sector.${s}`) : t('proposals.sector.other');
  const common = (version: number, updatedAt: string) => [
    t('admin.list.updated', { date: date(updatedAt) }),
    t('admin.list.version', { version }),
  ];
  // Os internos dizem para quem são (3B.8d); os públicos não dizem nada.
  const audience = (a: 'everyone' | 'supporters' | 'members') =>
    a === 'everyone' ? [] : [t(`admin.editor.audience.${a}`)];
  return { t, sector, common, audience };
}

export async function proposalRows(
  page: ProposalPage['data'],
  paths: Pick<ContentPaths, 'proposals'>,
): Promise<Row[]> {
  const { t, sector, common } = await labels();
  return page.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    statusLabel: t(`proposals.status.${p.status}`),
    href: `${paths.proposals}/${p.id}`,
    isDemo: p.isDemo,
    meta: [
      sector(p.sector),
      p.municipality?.name ?? t('home.proposals.national'),
      ...common(p.version, p.updatedAt),
    ],
  }));
}

export async function postRows(
  page: PostPage['data'],
  paths: Pick<ContentPaths, 'posts'>,
): Promise<Row[]> {
  const { t, sector, common, audience } = await labels();
  return page.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    statusLabel: t(`admin.status.${p.status}`),
    href: `${paths.posts}/${p.id}`,
    isDemo: p.isDemo,
    meta: [
      t(`admin.postType.${p.type}`),
      sector(p.category),
      ...audience(p.audience),
      ...common(p.version, p.updatedAt),
    ],
  }));
}

export async function documentRows(
  page: DocumentPage['data'],
  paths: Pick<ContentPaths, 'documents'>,
): Promise<Row[]> {
  const { t, common, audience } = await labels();
  return page.map((d) => ({
    id: d.id,
    title: d.title,
    status: d.status,
    statusLabel: t(`admin.status.${d.status}`),
    href: `${paths.documents}/${d.id}`,
    isDemo: d.isDemo,
    meta: [
      t(`documentsPage.categories.${d.category}`),
      ...audience(d.audience),
      ...common(d.version, d.updatedAt),
    ],
  }));
}
