import { buttonVariants } from '@republica/ui';
import { Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { Row } from './content-list';
import { ContentList, ListCard, ListFilters, Pagination } from './content-list';

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export interface ListQuery<S extends string> {
  status: S | undefined;
  mine: boolean;
  cursor: string | undefined;
}

/** Lê os filtros do URL; um estado desconhecido é ignorado (nunca dá erro). */
export function readListQuery<S extends string>(
  params: SearchParams,
  statuses: readonly S[],
): ListQuery<S> {
  const status = first(params.estado);
  return {
    status: status && (statuses as readonly string[]).includes(status) ? (status as S) : undefined,
    mine: first(params.meus) === '1',
    cursor: first(params.cursor),
  };
}

/** Página de lista do CMS: título, filtros, lista e paginação. */
export async function ListPage<S extends string>({
  title,
  path,
  query,
  statuses,
  result,
  newItem,
  intro,
}: {
  /** Botão "Novo…" (quando a conta pode criar). */
  newItem?: { href: string; label: string } | undefined;
  /** Uma frase sob o título (ex.: o que os filiados fazem aqui). */
  intro?: string | undefined;
  title: string;
  path: string;
  query: ListQuery<S>;
  statuses: { value: S; label: string }[];
  result: { ok: true; rows: Row[]; nextCursor: string | null } | { ok: false };
}) {
  const t = await getTranslations('admin.list');
  return (
    <div className="flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-h2 text-fg">{title}</h1>
        {newItem && (
          <Link href={newItem.href} className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {newItem.label}
          </Link>
        )}
      </div>
      {intro && <p className="max-w-prose text-body text-fg-muted">{intro}</p>}
      <ListFilters path={path} statuses={statuses} status={query.status} mine={query.mine} />
      <ListCard>
        <ContentList rows={result.ok ? result.rows : []} failed={!result.ok} label={title} />
      </ListCard>
      {result.ok && (
        <Pagination
          path={path}
          filters={{ estado: query.status, meus: query.mine ? '1' : undefined }}
          cursor={query.cursor}
          nextCursor={result.nextCursor}
        />
      )}
      <p className="sr-only" aria-live="polite">
        {result.ok && result.rows.length === 0 ? t('empty') : ''}
      </p>
    </div>
  );
}
