import { buttonVariants } from '@republica/ui';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

function withQuery(path: string, query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
  const s = params.toString();
  return s ? `${path}?${s}` : path;
}

/**
 * Paginação por cursor com ligações simples (funciona sem JavaScript e é partilhável).
 * Mantém os filtros ativos.
 */
export async function CursorPagination({
  path,
  filters,
  cursor,
  nextCursor,
}: {
  path: string;
  filters: Record<string, string | undefined>;
  cursor: string | undefined;
  nextCursor: string | null;
}) {
  if (!cursor && !nextCursor) return null;
  const t = await getTranslations('pagination');
  return (
    <nav aria-label={t('label')} className="flex flex-wrap items-center justify-between gap-3">
      {cursor ? (
        <Link href={withQuery(path, filters)} className={buttonVariants({ variant: 'ghost' })}>
          <ArrowLeft aria-hidden />
          {t('first')}
        </Link>
      ) : (
        <span />
      )}
      {nextCursor && (
        <Link
          href={withQuery(path, { ...filters, cursor: nextCursor })}
          className={buttonVariants({ variant: 'secondary' })}
        >
          {t('more')}
          <ArrowRight aria-hidden />
        </Link>
      )}
    </nav>
  );
}
