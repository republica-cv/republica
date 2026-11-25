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
import { ProfilePage, SignInPage } from '@/pages/account';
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

const routeTree = rootRoute.addChildren([
  homeRoute,
  signInRoute,
  profileRoute,
  notificationsRoute,
  pollsRoute,
  consultationsRoute,
  consultationRoute,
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
