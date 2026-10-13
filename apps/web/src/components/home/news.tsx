import type { PostSummary } from '@republica/validation';
import { EmptyState, ErrorState } from '@republica/ui';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Loaded } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { SectionCard } from './section-card';

export async function LatestNews({ result }: { result: Loaded<PostSummary[]> }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const category = (c: string) =>
    t.has(`proposals.sector.${c}`) ? t(`proposals.sector.${c}`) : t('proposals.sector.other');

  return (
    <SectionCard
      id="noticias-titulo"
      title={t('home.news.title')}
      seeAll={{ href: '/media', label: t('home.news.seeAll') }}
    >
      {!result.ok ? (
        <ErrorState message={t('states.error')} />
      ) : result.data.length === 0 ? (
        <EmptyState message={t('states.empty')} />
      ) : (
        <ul className="flex flex-col gap-4">
          {result.data.map((post) => (
            <li key={post.id}>
              <article className="flex gap-3">
                <span aria-hidden className="mt-1 h-12 w-1 shrink-0 rounded-full bg-cat-1" />
                <div className="flex flex-col gap-1">
                  <p className="text-caption text-fg-muted">
                    <span className="font-semibold text-link">{category(post.category)}</span>
                    {post.publishedAt && (
                      <>
                        {' · '}
                        <time dateTime={post.publishedAt}>
                          {formatDate(post.publishedAt, locale)}
                        </time>
                      </>
                    )}
                  </p>
                  <h3 className="text-body-sm font-semibold text-fg">
                    <Link href={`/media/noticias/${post.slug}`} className="hover:underline">
                      {post.title}
                    </Link>
                  </h3>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
