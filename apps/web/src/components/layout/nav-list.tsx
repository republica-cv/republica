'use client';

import { cn } from '@republica/ui';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { isActive, MAIN_NAV } from '@/lib/navigation';

/** Lista de navegação principal (sidebar e menu móvel). Marca a página atual com aria-current. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <ul className="flex flex-col gap-1">
      {MAIN_NAV.map(({ key, href, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={key}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex min-h-11 items-center gap-3 rounded-md px-3 text-body-sm font-medium',
                'transition-colors duration-200 motion-reduce:transition-none',
                active
                  ? 'bg-sidebar-active-bg text-sidebar-fg'
                  : 'text-sidebar-fg-muted hover:bg-white/5 hover:text-sidebar-fg',
              )}
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">{t(key)}</span>
              <ChevronRight
                aria-hidden
                className={cn(
                  'size-4 opacity-0 transition-opacity',
                  !active && 'group-hover:opacity-60',
                )}
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
