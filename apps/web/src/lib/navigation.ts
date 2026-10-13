import {
  BarChart3,
  CalendarDays,
  Compass,
  FileText,
  FolderOpen,
  HandHeart,
  House,
  Landmark,
  MapPin,
  MessagesSquare,
  Newspaper,
  Scale,
  Search,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

/** Chaves em `nav.*` de @republica/localization. */
export type NavKey =
  | 'home'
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

/** Navegação principal (especificação §8, ADR-011). Mesma ordem na sidebar e no menu móvel. */
export const MAIN_NAV: readonly NavItem[] = [
  { key: 'home', href: '/', icon: House },
  { key: 'movement', href: '/movimento', icon: Landmark },
  { key: 'vision', href: '/visao', icon: Compass },
  { key: 'proposals', href: '/propostas', icon: FileText },
  { key: 'agora', href: '/agora', icon: MessagesSquare },
  { key: 'territory', href: '/territorio', icon: MapPin },
  { key: 'media', href: '/media', icon: Newspaper },
  { key: 'agenda', href: '/agenda', icon: CalendarDays },
  { key: 'transparency', href: '/transparencia', icon: Scale },
  { key: 'data', href: '/dados', icon: BarChart3 },
  { key: 'documents', href: '/documentos', icon: FolderOpen },
  { key: 'participate', href: '/participar', icon: HandHeart },
];

/** Barra inferior no telemóvel: 5 destinos mais usados (docs/mobile.md). */
export const BOTTOM_NAV: readonly NavItem[] = [
  { key: 'home', href: '/', icon: House },
  { key: 'proposals', href: '/propostas', icon: FileText },
  { key: 'agora', href: '/agora', icon: MessagesSquare },
  { key: 'search', href: '/pesquisa', icon: Search },
  { key: 'profile', href: '/perfil', icon: UserRound },
];

/**
 * Secções ainda em construção: têm página própria a dizê-lo (nunca um 404 a meio da
 * navegação). Quando uma secção é implementada, sai desta lista e ganha rota própria.
 */
export const COMING_SOON_SECTIONS: Record<string, NavKey | 'legal'> = {
  movimento: 'movement',
  visao: 'vision',
  propostas: 'proposals',
  agora: 'agora',
  territorio: 'territory',
  media: 'media',
  agenda: 'agenda',
  transparencia: 'transparency',
  dados: 'data',
  documentos: 'documents',
  participar: 'participate',
  pesquisa: 'search',
  perfil: 'profile',
  entrar: 'profile',
  privacidade: 'legal',
  termos: 'legal',
  cookies: 'legal',
  acessibilidade: 'legal',
};

export function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}
