import type { PostSummary } from '@republica/validation';
import { EmptyState, ErrorState } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { PostItem } from '@/components/content/items';
import type { Loaded } from '@/lib/api';
import { SectionCard } from './section-card';

export async function LatestNews({ result }: { result: Loaded<PostSummary[]> }) {
  const t = await getTranslations();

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
              <PostItem post={post} showExcerpt={false} />
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
