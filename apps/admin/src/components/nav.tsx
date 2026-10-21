'use client';

import { cn } from '@republica/ui';
import { FileText, FolderOpen, House, Newspaper, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface Item {
  key: 'dashboard' | 'proposals' | 'posts' | 'documents';
  href: string;
  icon: LucideIcon;
}

export const ADMIN_NAV: readonly Item[] = [
  { key: 'dashboard', href: '/', icon: House },
  { key: 'proposals', href: '/propostas', icon: FileText },
  { key: 'posts', href: '/noticias', icon: Newspaper },
  { key: 'documents', href: '/documentos', icon: FolderOpen },
];

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/** Navegação do painel: vertical no computador, em linha (com scroll) no telemóvel. */
export function AdminNav() {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  return (
    <nav aria-label={t('label')}>
      <ul className="flex gap-1 overflow-x-auto desktop:flex-col desktop:overflow-visible">
        {ADMIN_NAV.map(({ key, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-md px-3 text-body-sm font-semibold whitespace-nowrap',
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
