import { Card, EmptyState, ErrorState } from '@republica/ui';
import { getTranslations } from 'next-intl/server';
import { EventItem } from '@/components/agenda/items';
import { CursorPagination } from '@/components/content/pagination';
import { ListTabs } from '@/components/content/tabs';
import { agendaPath } from '@/lib/agenda/paths';
import { load } from '@/lib/api';
import { authedApi } from '@/lib/auth/server';
import { searchParam } from '@/lib/seo';

/**
 * Os eventos que vêm aí (por data) ou os que passaram: os da plataforma (Ágora) ou os de uma
 * organização (3B.8a). Sem cache: com sessão, mostra em que eventos me inscrevi e a API
 * mostra também os internos de que a pessoa faz parte.
 */
export async function EventList({
  locale,
  query,
  organization,
}: {
  locale: string;
  query: Record<string, string | string[] | undefined>;
  organization?: string | undefined;
}) {
  const t = await getTranslations('agenda');
  const past = searchParam(query, 'quando') === 'passados';
  const cursor = searchParam(query, 'cursor');
  const path = agendaPath(organization);
  const page = await load(async () =>
    (await authedApi(locale)).events.list({
      when: past ? 'past' : 'upcoming',
      ...(organization && { organization }),
      limit: 20,
      ...(cursor && { cursor }),
    }),
  );
  return (
    <>
      <ListTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'upcoming', label: t('tabs.upcoming'), href: path, active: !past },
          { key: 'past', label: t('tabs.past'), href: `${path}?quando=passados`, active: past },
        ]}
      />
      <Card className="p-5">
        {!page.ok ? (
          <ErrorState message={t('error')} />
        ) : page.data.data.length === 0 ? (
          <EmptyState message={t(past ? 'empty.past' : 'empty.upcoming')} />
        ) : (
          <ul className="divide-y divide-line">
            {page.data.data.map((event) => (
              <li key={event.id} className="py-4 first:pt-0 last:pb-0">
                <EventItem event={event} headingLevel={2} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {page.ok && (
        <CursorPagination
          path={path}
          filters={{ quando: past ? 'passados' : undefined }}
          cursor={cursor}
          nextCursor={page.data.nextCursor}
        />
      )}
    </>
  );
}
