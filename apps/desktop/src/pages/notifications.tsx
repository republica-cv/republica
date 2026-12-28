import { formatDate } from '@republica/localization/format';
import { Button, cn, EmptyState, LoadingState } from '@republica/ui';
import type { Notification } from '@republica/validation';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate } from '@tanstack/react-router';
import { useLocale, useTranslations } from 'use-intl';
import { LoadError } from '@/components/content';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useSession } from '@/lib/session';

/** Na chave "me": sair da sessão apaga-a com o resto dos dados da conta. */
const KEY = ['me', 'notifications'] as const;
const PAGE = 30;

/**
 * Quantas por ler, para a sidebar: pede-se com sessão, ao voltar à janela e a cada
 * minuto enquanto a app está à vista.
 */
export function useUnreadCount() {
  const { status } = useSession();
  const api = useApi();
  return useQuery({
    queryKey: [...KEY, 'unread'],
    queryFn: async () => (await api.me.notifications.unreadCount()).count,
    enabled: status === 'signedIn',
    refetchInterval: 60_000,
  });
}

/** Texto de uma notificação, traduzido pelo tipo no idioma de quem lê. */
function useNotificationText() {
  const t = useTranslations('notifications');
  const reasons = useTranslations('comments.categories');
  return (n: Notification) =>
    t(`types.${n.type}`, {
      name: n.data.actorName ?? t('someone'),
      proposal: n.data.proposalTitle ?? n.data.debateTitle ?? '',
      debate: n.data.debateTitle ?? '',
      group: n.data.groupName ?? '',
      event: n.data.eventTitle ?? '',
      opportunity: n.data.opportunityTitle ?? '',
      organization: n.data.organizationName ?? '',
      note: n.data.note ?? '',
      reason: n.data.reason && reasons.has(n.data.reason) ? reasons(n.data.reason) : '',
    });
}

/** Rota /notificacoes (entrega 2.5): sem sessão, vai para /entrar. */
export function NotificationsPage() {
  const session = useSession();
  if (session.status === 'loading') return null;
  if (session.status !== 'signedIn') return <Navigate to="/entrar" />;
  return <Notifications />;
}

/**
 * Mais recentes primeiro; abrir marca como lida e segue para o conteúdo (propostas e
 * perfil na app; a adesão no site). As preferências escolhem-se no site.
 */
function Notifications() {
  const t = useTranslations('notifications');
  const ts = useTranslations('states');
  const api = useApi();
  const locale = useLocale();
  const client = useQueryClient();
  const navigate = useNavigate();
  const textOf = useNotificationText();
  const list = useInfiniteQuery({
    queryKey: [...KEY, 'list'],
    queryFn: ({ pageParam }) =>
      api.me.notifications.list({ limit: PAGE, ...(pageParam && { cursor: pageParam }) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const refresh = () => client.invalidateQueries({ queryKey: KEY });
  const markAll = useMutation({
    mutationFn: () => api.me.notifications.markRead({ all: true }),
    onSuccess: refresh,
  });
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const hasUnread = items.some((n) => !n.readAt);

  async function open(n: Notification) {
    if (!n.readAt) {
      await api.me.notifications.markRead({ ids: [n.id] }).catch(() => null);
      void refresh();
    }
    if (n.data.proposalSlug) {
      void navigate({ to: '/propostas/$slug', params: { slug: n.data.proposalSlug } });
    } else if (n.data.debateSlug) {
      // Ágora (2.8c): o debate e o grupo abrem na app.
      void navigate({ to: '/debates/$slug', params: { slug: n.data.debateSlug } });
    } else if (n.data.groupSlug) {
      void navigate({ to: '/grupos/$slug', params: { slug: n.data.groupSlug } });
    } else if (n.data.eventSlug) {
      // Agenda (2.9c): o evento abre na app.
      void navigate({ to: '/agenda/$slug', params: { slug: n.data.eventSlug } });
    } else if (n.data.opportunitySlug) {
      // Voluntariado (2.10c): a oportunidade abre na app.
      void navigate({ to: '/voluntariado/$slug', params: { slug: n.data.opportunitySlug } });
    } else if (n.type.startsWith('membership.')) {
      void openExternal(`${config.webUrl}/participar/membro`);
    } else if (n.type.startsWith('account.')) {
      void navigate({ to: '/perfil' });
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-h3 text-fg">{t('title')}</h1>
        <p className="text-body-sm text-fg-muted">{t('intro')}</p>
        <div className="flex flex-wrap items-center gap-3">
          {hasUnread && (
            <Button
              size="sm"
              variant="secondary"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              {t('markAll')}
            </Button>
          )}
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline"
            onClick={() => void openExternal(`${config.webUrl}/perfil/notificacoes`)}
          >
            {t('preferencesLink')}
          </button>
        </div>
      </div>

      <section className="rounded-xl bg-card px-6 shadow-sm">
        {list.isPending ? (
          <LoadingState label={ts('loading')} className="py-6" />
        ) : list.isError ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState message={t('empty')} className="py-6" />
        ) : (
          <ul aria-label={t('title')} className="divide-y divide-line">
            {items.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className={cn('text-body text-fg', !n.readAt && 'font-semibold')}>
                    {!n.readAt && <span className="sr-only">{t('unread')}: </span>}
                    {textOf(n)}
                  </p>
                  <time dateTime={n.createdAt} className="text-caption text-fg-muted">
                    {formatDate(n.createdAt, locale)}
                  </time>
                </div>
                <Button
                  size="sm"
                  variant={n.readAt ? 'ghost' : 'secondary'}
                  onClick={() => void open(n)}
                >
                  {t('open')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {list.hasNextPage && (
        <Button
          size="sm"
          variant="secondary"
          className="self-start"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          {t('more')}
        </Button>
      )}
    </div>
  );
}
