'use client';

import { cn } from '@republica/ui';
import { ClipboardList, House, Landmark, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV: readonly {
  key: 'home' | 'consultations' | 'assemblies';
  href: string;
  icon: LucideIcon;
}[] = [
  { key: 'home', href: '/', icon: House },
  { key: 'consultations', href: '/consultas', icon: ClipboardList },
  { key: 'assemblies', href: '/assembleias', icon: Landmark },
];

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/** Navegação do espaço cívico: sempre visível (três entradas), também no telemóvel. */
export function CivicNav() {
  const t = useTranslations('civic.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')}>
      <ul className="flex flex-wrap gap-1">
        {NAV.map(({ key, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-md px-3 text-body-sm font-semibold whitespace-nowrap',
                  active
                    ? 'bg-sidebar-active-bg text-sidebar-fg'
                    : 'text-sidebar-fg hover:bg-white/5',
                )}
              >
                <Icon aria-hidden className="size-5" />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
