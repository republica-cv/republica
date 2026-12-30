import type { OrganizationSection } from '@republica/validation';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  FolderOpen,
  HandHeart,
  House,
  Info,
  MapPin,
  MessagesSquare,
  Newspaper,
  Scale,
  Search,
  UserRound,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { sectionPath } from '@republica/deep-links';

/** Chaves em `nav.*` de @republica/localization. */
export type NavKey =
  | 'home'
  | 'organizations'
  | 'about'
  | 'movement'
  | 'vision'
  | 'proposals'
  | 'agora'
  | 'territory'
  | 'media'
  | 'agenda'
  | 'transparency'
  | 'data'
  | 'documents'
  | 'participate'
  | 'search'
  | 'profile';

export interface NavItem {
  key: NavKey;
  href: string;
  icon: LucideIcon;
}

/**
 * Navegação principal da plataforma (ADR-019, 3B.5b): só o que é de todos. O que é de uma
 * organização (propostas, notícias, agenda, transparência, adesão) está na página dela.
 * Mesma ordem na sidebar e no menu móvel.
 */
export const MAIN_NAV: readonly NavItem[] = [
  { key: 'home', href: '/', icon: House },
  { key: 'organizations', href: '/organizacoes', icon: Building2 },
  { key: 'agora', href: '/agora', icon: MessagesSquare },
  { key: 'data', href: '/dados', icon: BarChart3 },
  { key: 'territory', href: '/territorio', icon: MapPin },
  { key: 'about', href: '/sobre', icon: Info },
];

/**
 * Secções de uma organização (as que a API diz que ela já tem), na página dela: dentro de
 * `/organizacoes/<slug>` (3B.5c). `href` é o da organização n.º 1 (para o sitemap); a página
 * de cada organização usa o caminho dela (`sectionPath(secção, slug)`).
 */
export const ORGANIZATION_SECTION_NAV = {
  proposals: { href: sectionPath('proposals'), icon: FileText },
  news: { href: sectionPath('news'), icon: Newspaper },
  documents: { href: sectionPath('documents'), icon: FolderOpen },
  agenda: { href: sectionPath('agenda'), icon: CalendarDays },
  transparency: { href: sectionPath('transparency'), icon: Scale },
  polls: { href: sectionPath('polls'), icon: Vote },
  consultations: { href: sectionPath('consultations'), icon: ClipboardList },
  membership: { href: sectionPath('membership'), icon: HandHeart },
} as const satisfies Record<OrganizationSection, { href: string; icon: LucideIcon }>;

/** Barra inferior no telemóvel: 5 destinos mais usados (docs/mobile.md). */
export const BOTTOM_NAV: readonly NavItem[] = [
  { key: 'home', href: '/', icon: House },
  { key: 'organizations', href: '/organizacoes', icon: Building2 },
  { key: 'agora', href: '/agora', icon: MessagesSquare },
  { key: 'search', href: '/pesquisa', icon: Search },
  { key: 'profile', href: '/perfil', icon: UserRound },
];

/**
 * Secções ainda em construção: têm página própria a dizê-lo (nunca um 404 a meio da
 * navegação). Quando uma secção é implementada, sai desta lista e ganha rota própria.
 */
export const COMING_SOON_SECTIONS: Record<string, NavKey | 'legal'> = {
  agora: 'agora',
  territorio: 'territory',
  dados: 'data',
  participar: 'participate',
  pesquisa: 'search',
  cookies: 'legal',
  acessibilidade: 'legal',
};

export function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}
