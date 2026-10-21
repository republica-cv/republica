import {
  Button,
  buttonVariants,
  Card,
  EmptyState,
  ErrorState,
  StatusBadge,
  type BadgeStatus,
} from '@republica/ui';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

export interface Row {
  id: string;
  title: string;
  status: BadgeStatus;
  statusLabel: string;
  /** Linhas secundárias já traduzidas (setor, tipo, data, versão…). */
  meta: string[];
  isDemo: boolean;
  /** Página de edição (quando existir). */
  href?: string;
}

/** Lista de conteúdos do CMS: estado (ícone + texto), título e dados secundários. */
export async function ContentList({
  rows,
  failed,
  label,
}: {
  rows: Row[];
  failed: boolean;
  label: string;
}) {
  const t = await getTranslations('admin.list');
  if (failed) return <ErrorState message={t('error')} />;
  if (rows.length === 0) return <EmptyState message={t('empty')} />;
  return (
    <ul aria-label={label} className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={row.status} label={row.statusLabel} />
            {row.isDemo && (
              <span className="rounded-full bg-caution/10 px-2 py-0.5 text-caption text-caution">
                {t('demo')}
              </span>
            )}
          </div>
          <p className="font-heading text-h6 text-fg">
            {row.href ? (
              <Link href={row.href} className="hover:underline">
                {row.title}
              </Link>
            ) : (
              row.title
            )}
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-fg-muted">
            {row.meta.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Filtro por estado e "só os meus" (GET: funciona sem JavaScript, URL partilhável). */
export async function ListFilters({
  path,
  statuses,
  status,
  mine,
}: {
  path: string;
  statuses: { value: string; label: string }[];
  status: string | undefined;
  mine: boolean;
}) {
  const t = await getTranslations('admin.list');
  return (
    <form
      method="get"
      action={path}
      aria-label={t('filterLabel')}
      className="flex flex-wrap items-end gap-4"
    >
      <label className="flex flex-col gap-1 text-body-sm font-semibold text-fg">
        {t('status')}
        <select
          name="estado"
          defaultValue={status ?? ''}
          className="min-h-11 rounded-md border border-line bg-canvas px-3 text-body-sm font-normal text-fg"
        >
          <option value="">{t('all')}</option>
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
        <input
          type="checkbox"
          name="meus"
          value="1"
          defaultChecked={mine}
          className="size-5 accent-brand"
        />
        {t('mine')}
      </label>
      <Button type="submit" size="sm">
        {t('apply')}
      </Button>
      {(status || mine) && (
        <Link href={path} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
          {t('clear')}
        </Link>
      )}
    </form>
  );
}

const withQuery = (path: string, query: Record<string, string | undefined>) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
  const s = params.toString();
  return s ? `${path}?${s}` : path;
};

/** Paginação por cursor (mantém os filtros). */
export async function Pagination({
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
  const t = await getTranslations('admin.list');
  return (
    <nav aria-label={t('pagination')} className="flex flex-wrap justify-between gap-3">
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

export function ListCard({ children }: { children: React.ReactNode }) {
  return <Card className="p-5">{children}</Card>;
}
