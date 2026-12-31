import { ApiClientError } from '@republica/api-client';
import type { PostType } from '@republica/validation';
import { Card, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { redirect } from '@/i18n/navigation';
import { load, type serverApi } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { formatDate } from '@republica/localization/format';
import { jsonLd } from '@/lib/json-ld';
import { pageAlternates, searchParam } from '@/lib/seo';
import { contentLabels, InternalTag, PostItem, postPath } from './items';
import { Markdown } from './markdown';
import { PageHeader, PageShell } from './page-header';
import { CursorPagination } from './pagination';
import { sectionPath } from '@republica/deep-links';
import { organizationCrumbs } from '@/lib/organizations/crumbs';
import { requireSection } from '@/lib/organizations/sections';

const PAGE_SIZE = 12;

export const POST_SECTIONS = {
  news: { section: 'news', label: 'news' },
  article: { section: 'articles', label: 'articles' },
} as const satisfies Record<PostType, { section: 'news' | 'articles'; label: 'news' | 'articles' }>;

/** As notícias ou os artigos de uma organização, na página dela (3B.8c). */
export const postSectionPath = (type: PostType, organization: string) =>
  sectionPath(POST_SECTIONS[type].section, organization);

/** Os parâmetros da rota: o idioma e a organização (`slug`). */
type Params = Promise<{ locale: string; slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// ───────────────────────── Listas ─────────────────────────

export async function postListMetadata(type: PostType, params: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'mediaPage' });
  const section = POST_SECTIONS[type];
  return {
    title: t(section.label),
    description: t('intro'),
    alternates: pageAlternates(postSectionPath(type, slug), locale),
  };
}

export async function PostListPage({
  type,
  params,
  searchParams,
}: {
  type: PostType;
  params: Params;
  searchParams: SearchParams;
}) {
  const { locale, slug: org } = await params;
  const organization = await requireSection(locale, org, 'news');
  setRequestLocale(locale);
  const cursor = searchParam(await searchParams, 'cursor');
  const t = await getTranslations();
  const section = POST_SECTIONS[type];
  const page = await load(async () =>
    // Com a sessão de quem vê: também as internas da organização dele (3B.8d).
    (await authedApi(locale)).posts.list({ type, organization: org, limit: PAGE_SIZE, cursor }),
  );
  const title = t(`mediaPage.${section.label}`);
  const { name, crumbs } = await organizationCrumbs(organization, org);

  return (
    <PageShell>
      <PageHeader
        title={title}
        intro={
          name ? t('mediaPage.organizationIntro', { organization: name }) : t('mediaPage.intro')
        }
        crumbs={[
          ...crumbs,
          { label: t('mediaPage.title'), href: sectionPath('media', org) },
          { label: title },
        ]}
      />
      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('states.error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t('mediaPage.empty')} />
        ) : (
          <ul className="flex flex-col gap-5">
            {page.data.data.map((post) => (
              <li key={post.id}>
                <PostItem post={post} headingLevel={2} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && (
        <CursorPagination
          path={postSectionPath(type, org)}
          filters={{}}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </PageShell>
  );
}

// ───────────────────────── Detalhe ─────────────────────────

type Post = Awaited<ReturnType<ReturnType<typeof serverApi>['posts']['get']>>;

/** Um só pedido por página (metadados e conteúdo). 404 da API → página 404. */
const getPost = cache(async (locale: string, slug: string): Promise<Post | null> => {
  try {
    return await (await authedApi(locale)).posts.get(slug);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    return null;
  }
});

/** O idioma, a organização da rota e a publicação. */
type DetailParams = Promise<{ locale: string; organization: string; slug: string }>;

export async function postDetailMetadata(params: DetailParams): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = await getPost(locale, slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    alternates: pageAlternates(postPath(post), locale, { translations: false }),
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      ...(post.publishedAt && { publishedTime: post.publishedAt }),
      modifiedTime: post.updatedAt,
    },
  };
}

export async function PostDetailPage({ type, params }: { type: PostType; params: DetailParams }) {
  const { locale, organization: org, slug } = await params;
  const organization = await requireSection(locale, org, 'news');
  setRequestLocale(locale);
  const { t, sector } = await contentLabels();
  const section = POST_SECTIONS[type];
  const crumbs = [
    ...(await organizationCrumbs(organization, org)).crumbs,
    { label: t('mediaPage.title'), href: sectionPath('media', org) },
    { label: t(`mediaPage.${section.label}`), href: postSectionPath(type, org) },
  ];
  const post = await getPost(locale, slug);

  if (!post) {
    return (
      <PageShell>
        <PageHeader title={t(`mediaPage.${section.label}`)} crumbs={crumbs} />
        <ErrorState message={t('states.error')} />
      </PageShell>
    );
  }
  // Um artigo aberto pelo caminho das notícias (ou o contrário), ou pela página de outra
  // organização (ex.: uma ligação de antes da 3B.8c), vai para o caminho certo.
  if (post.type !== type || post.organization.slug !== org) {
    redirect({ href: postPath(post), locale });
  }

  const published = formatDate(post.publishedAt, locale);
  const author = post.author.displayName ?? t('meta.siteName');
  const structured = {
    '@context': 'https://schema.org',
    '@type': type === 'news' ? 'NewsArticle' : 'Article',
    headline: post.title,
    description: post.excerpt,
    ...(post.publishedAt && { datePublished: post.publishedAt }),
    dateModified: post.updatedAt,
    author: { '@type': 'Organization', name: author },
    publisher: { '@type': 'Organization', name: t('meta.siteName'), url: config.siteUrl },
    inLanguage: post.locale,
  };

  return (
    <PageShell>
      <script
        type="application/ld+json"
        // JSON gerado por nós e escapado por jsonLd().
        dangerouslySetInnerHTML={{ __html: jsonLd(structured) }}
      />
      <PageHeader
        title={post.title}
        intro={post.excerpt}
        crumbs={[...crumbs, { label: post.title }]}
      >
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-fg-muted">
          <span className="font-semibold text-link">{sector(post.category)}</span>
          <InternalTag item={post} />
          {published && post.publishedAt && (
            <time dateTime={post.publishedAt}>
              {t('mediaPage.publishedOn', { date: published })}
            </time>
          )}
          <span>{t('mediaPage.by', { author })}</span>
        </p>
      </PageHeader>
      <article className="max-w-3xl">
        <Markdown>{post.body}</Markdown>
      </article>
    </PageShell>
  );
}
