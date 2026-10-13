import { Card, cn } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

/** Cartão de secção da homepage: título (h2), ligação "ver todas" e conteúdo. */
export function SectionCard({
  title,
  id,
  seeAll,
  children,
  className,
}: {
  title: string;
  id: string;
  seeAll?: { href: string; label: string };
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <section aria-labelledby={id} className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-4 p-5 pb-3">
          <h2 id={id} className="font-heading text-h5 text-fg">
            {title}
          </h2>
          {seeAll && (
            <Link
              href={seeAll.href}
              className="inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline"
            >
              {seeAll.label}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          )}
        </div>
        <div className="flex-1 px-5 pb-5">{children}</div>
      </section>
    </Card>
  );
}
