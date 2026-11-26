import { cn } from '@republica/ui';
import { Link } from '@/i18n/navigation';

/** Separadores de uma lista (ex.: ordenação dos debates). O ativo tem aria-current. */
export function ListTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                tab.active
                  ? 'border-brand bg-brand text-on-brand'
                  : 'border-line text-fg hover:bg-fg/5',
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
