'use client';

import { cn } from '@republica/ui';
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  FileText,
  FolderOpen,
  HandHeart,
  House,
  Landmark,
  MapPin,
  Newspaper,
  Scale,
  ShieldAlert,
  ToggleRight,
  UsersRound,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { canSee, type Section } from '@/lib/access';

interface Item {
  key: 'dashboard' | Section;
  href: string;
  icon: LucideIcon;
}

export const ADMIN_NAV: readonly Item[] = [
  { key: 'dashboard', href: '/', icon: House },
  { key: 'proposals', href: '/propostas', icon: FileText },
  { key: 'posts', href: '/noticias', icon: Newspaper },
  { key: 'documents', href: '/documentos', icon: FolderOpen },
  { key: 'members', href: '/membros', icon: UsersRound },
  { key: 'organizations', href: '/organizacoes', icon: Landmark },
  { key: 'moderation', href: '/moderacao', icon: ShieldAlert },
  { key: 'polls', href: '/sondagens', icon: Vote },
  { key: 'consultations', href: '/consultas', icon: ClipboardList },
  { key: 'events', href: '/eventos', icon: CalendarDays },
  { key: 'volunteering', href: '/voluntariado', icon: HandHeart },
  { key: 'territory', href: '/territorio', icon: MapPin },
  { key: 'data', href: '/dados', icon: BarChart3 },
  { key: 'finance', href: '/financas', icon: Scale },
  { key: 'flags', href: '/funcionalidades', icon: ToggleRight },
];

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/**
 * Navegação do painel: vertical no computador; em linhas (todas visíveis) no telemóvel.
 * Só as secções a que a conta tem acesso (a API volta a verificar cada pedido).
 */
export function AdminNav({ permissions }: { permissions: readonly string[] }) {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();
  const items = ADMIN_NAV.filter(
    (item) => item.key === 'dashboard' || canSee(permissions, item.key),
  );
  return (
    <nav aria-label={t('label')}>
      <ul className="flex flex-wrap gap-1 desktop:flex-col">
        {items.map(({ key, href, icon: Icon }) => {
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
