import 'server-only';
import type { ApiClient } from '@republica/api-client';
import { getTranslations } from 'next-intl/server';
import type { Row } from '@republica/management/components/content-list';

/**
 * Converte as listas do CMS em linhas para o ecrã (textos já traduzidos).
 * Uma função por tipo, para o painel inicial e as páginas de lista.
 */

type CmsLists = ApiClient['cms'];
type ProposalPage = Awaited<ReturnType<CmsLists['proposals']['list']>>;
type PostPage = Awaited<ReturnType<CmsLists['posts']['list']>>;
type DocumentPage = Awaited<ReturnType<CmsLists['documents']['list']>>;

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
  return { t, sector, common };
}

export async function proposalRows(page: ProposalPage['data']): Promise<Row[]> {
  const { t, sector, common } = await labels();
  return page.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    statusLabel: t(`proposals.status.${p.status}`),
    href: `/propostas/${p.id}`,
    isDemo: p.isDemo,
    meta: [
      sector(p.sector),
      p.municipality?.name ?? t('home.proposals.national'),
      ...common(p.version, p.updatedAt),
    ],
  }));
}

export async function postRows(page: PostPage['data']): Promise<Row[]> {
  const { t, sector, common } = await labels();
  return page.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    statusLabel: t(`admin.status.${p.status}`),
    href: `/noticias/${p.id}`,
    isDemo: p.isDemo,
    meta: [t(`admin.postType.${p.type}`), sector(p.category), ...common(p.version, p.updatedAt)],
  }));
}

export async function documentRows(page: DocumentPage['data']): Promise<Row[]> {
  const { t, common } = await labels();
  return page.map((d) => ({
    id: d.id,
    title: d.title,
    status: d.status,
    statusLabel: t(`admin.status.${d.status}`),
    href: `/documentos/${d.id}`,
    isDemo: d.isDemo,
    meta: [t(`documentsPage.categories.${d.category}`), ...common(d.version, d.updatedAt)],
  }));
}
