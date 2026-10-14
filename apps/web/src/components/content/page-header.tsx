import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

export interface Crumb {
  label: string;
  href?: string;
}

/** Caminho de navegação (WAI-ARIA breadcrumb). O último elemento é a página atual. */
export async function Breadcrumbs({ items }: { items: Crumb[] }) {
  const t = await getTranslations('breadcrumb');
  const all: Crumb[] = [{ label: t('home'), href: '/' }, ...items];
  return (
    <nav aria-label={t('label')}>
      <ol className="flex flex-wrap items-center gap-1 text-caption text-fg-muted">
        {all.map((item, i) => {
          const last = i === all.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="inline-flex items-center gap-1">
              {last || !item.href ? (
                <span aria-current={last ? 'page' : undefined} className="line-clamp-1">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="inline-flex min-h-6 items-center hover:underline">
                  {item.label}
                </Link>
              )}
              {!last && <ChevronRight aria-hidden className="size-3.5" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Cabeçalho de página: caminho, título (h1), introdução e conteúdo extra. */
export async function PageHeader({
  title,
  intro,
  crumbs,
  children,
}: {
  title: string;
  intro?: string;
  crumbs: Crumb[];
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3">
      <Breadcrumbs items={crumbs} />
      <h1 className="font-editorial text-h2 text-fg desktop:text-h1">{title}</h1>
      {intro && <p className="max-w-3xl text-body text-fg-muted">{intro}</p>}
      {children}
    </header>
  );
}

/** Contentor das páginas de conteúdo. */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 desktop:px-8">{children}</div>
  );
}
