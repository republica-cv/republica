import { ApiClientError } from '@republica/api-client';
import type { PostType } from '@republica/validation';
import { Card, EmptyState, ErrorState } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { redirect } from '@/i18n/navigation';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { formatDate } from '@republica/localization/format';
import { jsonLd } from '@/lib/json-ld';
import { pageAlternates, searchParam } from '@/lib/seo';
import { contentLabels, PostItem, postPath } from './items';
import { Markdown } from './markdown';
import { PageHeader, PageShell } from './page-header';
import { CursorPagination } from './pagination';
import { sectionPath } from '@republica/deep-links';

const PAGE_SIZE = 12;

export const POST_SECTIONS = {
  news: { path: sectionPath('news'), label: 'news' },
  article: { path: sectionPath('articles'), label: 'articles' },
} as const satisfies Record<PostType, { path: string; label: 'news' | 'articles' }>;

type Params = Promise<{ locale: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// ───────────────────────── Listas ─────────────────────────

export async function postListMetadata(type: PostType, params: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'mediaPage' });
  const section = POST_SECTIONS[type];
  return {
    title: t(section.label),
    description: t('intro'),
    alternates: pageAlternates(section.path, locale),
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
  const { locale } = await params;
  setRequestLocale(locale);
  const cursor = searchParam(await searchParams, 'cursor');
  const t = await getTranslations();
  const section = POST_SECTIONS[type];
  const page = await load(() => serverApi(locale).posts.list({ type, limit: PAGE_SIZE, cursor }));
  const title = t(`mediaPage.${section.label}`);

  return (
    <PageShell>
      <PageHeader
        title={title}
        intro={t('mediaPage.intro')}
        crumbs={[{ label: t('mediaPage.title'), href: sectionPath('media') }, { label: title }]}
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
          path={section.path}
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
    return await serverApi(locale).posts.get(slug);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    return null;
  }
});

type DetailParams = Promise<{ locale: string; slug: string }>;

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
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const { t, sector } = await contentLabels();
  const section = POST_SECTIONS[type];
  const crumbs = [
    { label: t('mediaPage.title'), href: sectionPath('media') },
    { label: t(`mediaPage.${section.label}`), href: section.path },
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
  // Um artigo aberto pelo caminho das notícias (ou o contrário) vai para o caminho certo.
  if (post.type !== type) redirect({ href: postPath(post), locale });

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
