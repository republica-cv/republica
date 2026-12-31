'use client';

import { cn } from '@republica/ui';
import {
  CalendarDays,
  ClipboardList,
  FileText,
  House,
  IdCard,
  Landmark,
  Lightbulb,
  Newspaper,
  UserCheck,
  UsersRound,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface Item {
  key:
    | 'overview'
    | 'members'
    | 'proposals'
    | 'posts'
    | 'documents'
    | 'events'
    | 'polls'
    | 'consultations'
    | 'finance'
    | 'profile'
    | 'team';
  path: string;
  icon: LucideIcon;
  /** A permissão (na organização) que mostra o item; sem ela, só o início. */
  permission?:
    | 'organization:manage'
    | 'member:manage'
    | 'proposal:create'
    | 'post:create'
    | 'document:create'
    | 'event:manage'
    | 'poll:manage'
    | 'consultation:manage'
    | 'finance:manage';
}

const ITEMS: readonly Item[] = [
  { key: 'overview', path: '', icon: House },
  { key: 'members', path: '/membros', icon: UserCheck, permission: 'member:manage' },
  // Propostas: também os filiados (as suas); notícias e documentos: a direção e os editores.
  { key: 'proposals', path: '/propostas', icon: Lightbulb, permission: 'proposal:create' },
  { key: 'posts', path: '/noticias', icon: Newspaper, permission: 'post:create' },
  { key: 'documents', path: '/documentos', icon: FileText, permission: 'document:create' },
  { key: 'events', path: '/eventos', icon: CalendarDays, permission: 'event:manage' },
  { key: 'polls', path: '/sondagens', icon: Vote, permission: 'poll:manage' },
  {
    key: 'consultations',
    path: '/consultas',
    icon: ClipboardList,
    permission: 'consultation:manage',
  },
  // As contas (3B.9b): a tesouraria e a direção.
  { key: 'finance', path: '/tesouraria', icon: Landmark, permission: 'finance:manage' },
  { key: 'profile', path: '/perfil', icon: IdCard, permission: 'organization:manage' },
  { key: 'team', path: '/equipa', icon: UsersRound, permission: 'organization:manage' },
];

/**
 * Navegação de uma organização: vertical no computador, em linha no telemóvel. Cada item só
 * com a permissão dele na organização (a API volta a verificar cada pedido).
 */
export function OrgNav({ slug, permissions }: { slug: string; permissions: readonly string[] }) {
  const t = useTranslations('console.nav');
  const pathname = usePathname();
  const items = ITEMS.filter((item) => !item.permission || permissions.includes(item.permission));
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
