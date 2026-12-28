'use client';

import { cn } from '@republica/ui';
import { House, IdCard, UsersRound, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface Item {
  key: 'overview' | 'profile' | 'team';
  path: string;
  icon: LucideIcon;
}

const ITEMS: readonly Item[] = [
  { key: 'overview', path: '', icon: House },
  { key: 'profile', path: '/perfil', icon: IdCard },
  { key: 'team', path: '/equipa', icon: UsersRound },
];

/**
 * Navegação de uma organização: vertical no computador, em linha no telemóvel. Perfil e
 * equipa só para a direção (a API volta a verificar cada pedido).
 */
export function OrgNav({ slug, manage }: { slug: string; manage: boolean }) {
  const t = useTranslations('console.nav');
  const pathname = usePathname();
  const items = ITEMS.filter((item) => item.key === 'overview' || manage);
  return (
    <nav aria-label={t('label')}>
      <ul className="flex flex-wrap gap-1 desktop:flex-col">
        {items.map(({ key, path, icon: Icon }) => {
          const href = `/${slug}${path}`;
          const active = path === '' ? pathname === href : pathname.startsWith(href);
          return (
            <li key={key} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-md px-3 text-body-sm font-semibold whitespace-nowrap text-fg',
                  active ? 'bg-fg/8' : 'hover:bg-fg/5',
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
