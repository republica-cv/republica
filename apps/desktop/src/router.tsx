import { EmptyState } from '@republica/ui';
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { CommandPalette, usePaletteShortcut } from '@/components/command-palette';
import { Sidebar } from '@/components/sidebar';
import { useSystemLinks } from '@/lib/links';
import { ProfilePage, SignInPage } from '@/pages/account';
import { AgendaPage, EventPage } from '@/pages/agenda';
import { OpportunityPage, VolunteeringPage } from '@/pages/volunteering';
import { IndicatorPage, ObservatoryPage } from '@/pages/observatory';
import {
  ChapterPage,
  CommunityPage,
  DiasporaPage,
  IslandPage,
  MunicipalityPage,
  TerritoryPage,
} from '@/pages/territory';
import { TransparencyPage } from '@/pages/transparency';
import {
  DebatePage,
  DebatesPage,
  GroupPage,
  GroupsPage,
  NewDebatePage,
  NewGroupPage,
} from '@/pages/agora';
import { HomePage } from '@/pages/home';
import { NotificationsPage } from '@/pages/notifications';
import { ConsultationPage, ConsultationsPage } from '@/pages/consultations';
import { PollsPage } from '@/pages/polls';
import { ProposalPage, ProposalsLayout, SelectProposal } from '@/pages/proposals';

/** Janela da app: sidebar + conteúdo; a paleta (Ctrl+K) está sempre disponível. */
function AppLayout() {
  const t = useTranslations('a11y');
  const [paletteOpen, setPaletteOpen] = useState(false);
  usePaletteShortcut(setPaletteOpen);
  // Ligações republica:// abertas no sistema (2.11b).
  useSystemLinks();
  return (
    <div className="flex h-full">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:p-3"
      >
        {t('skipToContent')}
      </a>
      <Sidebar onOpenPalette={() => setPaletteOpen(true)} />
      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

function NotFound() {
  const t = useTranslations('notFound');
  return <EmptyState message={t('body')} className="m-8" />;
}

const rootRoute = createRootRoute({ component: AppLayout, notFoundComponent: NotFound });
const homeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: HomePage });
const proposalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/propostas',
  component: ProposalsLayout,
});
const proposalsIndexRoute = createRoute({
  getParentRoute: () => proposalsRoute,
  path: '/',
  component: SelectProposal,
});
const proposalRoute = createRoute({
  getParentRoute: () => proposalsRoute,
  path: '$slug',
  component: ProposalPage,
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/entrar',
  component: SignInPage,
});
const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/perfil',
  component: ProfilePage,
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notificacoes',
  component: NotificationsPage,
});

const pollsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sondagens',
  component: PollsPage,
});

const consultationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/consultas',
  component: ConsultationsPage,
});
const consultationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/consultas/$id',
  component: ConsultationPage,
});

// Ágora (2.8c): debates e grupos. "novo" tem prioridade sobre o slug (rota estática).
const debatesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/debates',
  component: DebatesPage,
});
const newDebateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/debates/novo',
  component: NewDebatePage,
});
const debateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/debates/$slug',
  component: DebatePage,
});
const groupsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/grupos',
  component: GroupsPage,
});
const newGroupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/grupos/novo',
  component: NewGroupPage,
});
const groupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/grupos/$slug',
  component: GroupPage,
});

// Agenda (2.9c).
const agendaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/agenda',
  component: AgendaPage,
});
const eventRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/agenda/$slug',
  component: EventPage,
});

// Voluntariado (2.10c).
const volunteeringRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/voluntariado',
  component: VolunteeringPage,
});
const opportunityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/voluntariado/$slug',
  component: OpportunityPage,
});

// Observatório (3.1d).
const observatoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dados',
  component: ObservatoryPage,
});
const indicatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dados/$slug',
  component: IndicatorPage,
});

// Transparência (3.2d).
const transparencyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/transparencia',
  component: TransparencyPage,
});

// Território e Diáspora (3.3d).
const territoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/territorio',
  component: TerritoryPage,
});
const islandRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/territorio/$ilha',
  component: IslandPage,
});
const municipalityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/territorio/$ilha/$concelho',
  component: MunicipalityPage,
});
const chapterRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/territorio/nucleos/$slug',
  component: ChapterPage,
});
const diasporaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/diaspora',
  component: DiasporaPage,
});
const communityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/diaspora/$slug',
  component: CommunityPage,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  signInRoute,
  profileRoute,
  notificationsRoute,
  pollsRoute,
  consultationsRoute,
  consultationRoute,
  debatesRoute,
  newDebateRoute,
  debateRoute,
  groupsRoute,
  newGroupRoute,
  groupRoute,
  agendaRoute,
  eventRoute,
  volunteeringRoute,
  opportunityRoute,
  observatoryRoute,
  indicatorRoute,
  transparencyRoute,
  territoryRoute,
  islandRoute,
  municipalityRoute,
  chapterRoute,
  diasporaRoute,
  communityRoute,
  proposalsRoute.addChildren([proposalsIndexRoute, proposalRoute]),
]);

/**
 * Histórico por hash (#/propostas/…): a WebView serve só o index.html, por isso um
 * recarregamento nunca procura um ficheiro que não existe.
 */
export function createAppRouter(history = createHashHistory()) {
  return createRouter({ routeTree, history });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
