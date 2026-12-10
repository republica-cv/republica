import { cn } from '@republica/ui';
import { Link } from '@tanstack/react-router';
import {
  BarChart3,
  Bell,
  CalendarDays,
  ClipboardList,
  HandHeart,
  MessagesSquare,
  ExternalLink,
  FileText,
  House,
  LogIn,
  MapPin,
  Scale,
  Search,
  UserRound,
  Users,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'use-intl';
import { config } from '@/lib/config';
import { useFlag } from '@/lib/flags';
import { openExternal } from '@/lib/external';
import { useSession } from '@/lib/session';
import { useUnreadCount } from '@/pages/notifications';

/** Secções já disponíveis na app de desktop (as restantes estão no site). */
export const NAV: readonly {
  key: 'home' | 'proposals';
  to: '/' | '/propostas';
  icon: LucideIcon;
}[] = [
  { key: 'home', to: '/', icon: House },
  { key: 'proposals', to: '/propostas', icon: FileText },
];

const itemClass =
  'flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-body-sm font-medium transition-colors duration-200 motion-reduce:transition-none';

/** Sidebar navy persistente (ADR-011), com a paleta de comandos e a ligação ao site. */
export function Sidebar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const t = useTranslations();
  const { status } = useSession();
  const unread = useUnreadCount().data ?? 0;
  // Ágora (2.8c): debates e grupos, só com a flag `agora`.
  const agora = useFlag('agora');
  // Agenda (2.9c): só com a flag `events`.
  const events = useFlag('events');
  // Voluntariado (2.10c): só com a flag `volunteering`.
  const volunteering = useFlag('volunteering');
  // Sondagens (2.6c): só com a flag `polls`.
  const polls = useFlag('polls');
  // Consultas (2.7c): só com a flag `consultations`.
  const consultations = useFlag('consultations');
  // Observatório (3.1d): só com a flag `observatory`.
  const observatory = useFlag('observatory');
  // Transparência (3.2d): só com a flag `transparency`.
  const transparency = useFlag('transparency');
  // Território e Diáspora (3.3d): só com a flag `territory`.
  const territory = useFlag('territory');
  const sections = [
    ...(agora
      ? [
          { to: '/debates' as const, label: t('agora.debates.title'), icon: MessagesSquare },
          { to: '/grupos' as const, label: t('agora.groups.title'), icon: Users },
        ]
      : []),
    ...(events ? [{ to: '/agenda' as const, label: t('agenda.title'), icon: CalendarDays }] : []),
    ...(volunteering
      ? [{ to: '/voluntariado' as const, label: t('volunteering.title'), icon: HandHeart }]
      : []),
    ...(polls ? [{ to: '/sondagens' as const, label: t('polls.title'), icon: Vote }] : []),
    ...(consultations
      ? [{ to: '/consultas' as const, label: t('consultations.title'), icon: ClipboardList }]
      : []),
    ...(observatory
      ? [{ to: '/dados' as const, label: t('observatory.title'), icon: BarChart3 }]
      : []),
    ...(transparency
      ? [{ to: '/transparencia' as const, label: t('transparency.title'), icon: Scale }]
      : []),
    ...(territory
      ? [{ to: '/territorio' as const, label: t('territory.title'), icon: MapPin }]
      : []),
  ];
  // Com sessão, o Perfil; sem sessão (ou a meio do login), Entrar.
  const account =
    status === 'signedIn'
      ? { to: '/perfil' as const, label: t('nav.profile'), icon: UserRound }
      : { to: '/entrar' as const, label: t('auth.signIn.title'), icon: LogIn };
  return (
    <aside className="flex w-64 shrink-0 flex-col gap-6 overflow-y-auto bg-sidebar px-4 py-6">
      <Link to="/" className="flex items-center gap-3 rounded-md px-2">
        <img src="/images/republica-symbol.svg" alt="" width={44} height={44} />
        <span className="flex flex-col leading-none">
          <span className="font-editorial text-h4 font-semibold tracking-[0.18em] text-sidebar-fg">
            {t('meta.siteName')}
          </span>
          <span className="sr-only"> — {t('a11y.home')}</span>
          <span
            aria-hidden
            className="mt-1 text-[0.5rem] font-semibold tracking-[0.14em] whitespace-nowrap text-sidebar-fg-muted uppercase"
          >
            {t('meta.tagline')}
          </span>
        </span>
      </Link>

      <button
        type="button"
        onClick={onOpenPalette}
        className={cn(
          itemClass,
          'border border-white/15 text-sidebar-fg-muted hover:text-sidebar-fg',
        )}
      >
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="flex-1">{t('desktop.palette.open')}</span>
        <kbd className="rounded bg-white/10 px-1.5 text-caption">
          {t('desktop.palette.shortcut')}
        </kbd>
      </button>

      <nav aria-label={t('a11y.mainNavigation')} className="flex-1">
        <ul className="flex flex-col gap-1">
          {NAV.map(({ key, to, icon: Icon }) => (
            <li key={key}>
              <Link
                to={to}
                activeOptions={{ exact: to === '/' }}
                className={cn(
                  itemClass,
                  'text-sidebar-fg-muted hover:bg-white/5 hover:text-sidebar-fg',
                )}
                activeProps={{
                  'aria-current': 'page',
                  className: 'bg-sidebar-active-bg text-sidebar-fg hover:bg-sidebar-active-bg',
                }}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {t(`nav.${key}`)}
              </Link>
            </li>
          ))}
          {sections.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className={cn(
                  itemClass,
                  'text-sidebar-fg-muted hover:bg-white/5 hover:text-sidebar-fg',
                )}
                activeProps={{
                  'aria-current': 'page',
                  className: 'bg-sidebar-active-bg text-sidebar-fg hover:bg-sidebar-active-bg',
                }}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {status === 'signedIn' && (
        <Link
          to="/notificacoes"
          aria-label={t('topbar.notificationsUnread', { count: unread })}
          className={cn(itemClass, 'text-sidebar-fg-muted hover:bg-white/5 hover:text-sidebar-fg')}
          activeProps={{
            'aria-current': 'page',
            className: 'bg-sidebar-active-bg text-sidebar-fg hover:bg-sidebar-active-bg',
          }}
        >
          <Bell aria-hidden className="size-5 shrink-0" />
          <span className="flex-1">{t('topbar.notifications')}</span>
          {unread > 0 && (
            <span
              aria-hidden
              className="flex min-w-5 items-center justify-center rounded-full bg-negative px-1 text-caption font-semibold text-canvas"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Link>
      )}

      {status !== 'unavailable' && (
        <Link
          to={account.to}
          className={cn(itemClass, 'text-sidebar-fg-muted hover:bg-white/5 hover:text-sidebar-fg')}
          activeProps={{
            'aria-current': 'page',
            className: 'bg-sidebar-active-bg text-sidebar-fg hover:bg-sidebar-active-bg',
          }}
        >
          <account.icon aria-hidden className="size-5 shrink-0" />
          {account.label}
        </Link>
      )}

      <div className="rounded-lg border border-white/10 bg-white/5 p-4">
        <p className="text-body-sm text-sidebar-fg-muted">{t('desktop.moreOnWeb')}</p>
        <button
          type="button"
          onClick={() => void openExternal(config.webUrl)}
          className="mt-3 inline-flex min-h-11 items-center gap-2 text-body-sm font-semibold text-sidebar-fg underline"
        >
          {t('desktop.openWeb')}
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only">{t('a11y.externalLink')}</span>
        </button>
      </div>
    </aside>
  );
}
