import { formatDate } from '@republica/localization/format';
import type { Notification } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Linking, Pressable, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { radius, space, useTheme } from '@/theme';
import { eventPath } from './agenda';
import { opportunityPath } from './volunteering';
import { debatePath, groupPath } from './agora';
import { Button } from './button';
import { ErrorState } from './states';
import { Body, Heading } from './text';

/** Na chave "me": sair da sessão apaga-a com o resto dos dados da conta. */
const KEY = ['me', 'notifications'] as const;
const LATEST = 10;

/** Texto de uma notificação, traduzido pelo tipo no idioma de quem lê. */
export function useNotificationText() {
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

/**
 * Notificações no Perfil (entrega 2.5): as mais recentes; tocar marca como lida e abre o
 * conteúdo (propostas na app; a adesão na web). As preferências escolhem-se na web.
 */
export function NotificationsCard() {
  const t = useTranslations('notifications');
  const api = useApi();
  const client = useQueryClient();
  const router = useRouter();
  const locale = useLocale();
  const { colors } = useTheme();
  const textOf = useNotificationText();
  const query = useQuery({
    queryKey: [...KEY, 'latest'],
    queryFn: () => api.me.notifications.list({ limit: LATEST }),
  });
  // A contagem vem da API: pode haver mais por ler do que as que aqui se mostram.
  const count = useQuery({
    queryKey: [...KEY, 'unread'],
    queryFn: async () => (await api.me.notifications.unreadCount()).count,
  });
  const refresh = () => client.invalidateQueries({ queryKey: KEY });
  const markAll = useMutation({
    mutationFn: () => api.me.notifications.markRead({ all: true }),
    onSuccess: refresh,
  });
  const items = query.data?.data ?? [];
  const unread = count.data ?? items.filter((n) => !n.readAt).length;

  async function open(n: Notification) {
    if (!n.readAt) {
      await api.me.notifications.markRead({ ids: [n.id] }).catch(() => null);
      void refresh();
    }
    if (n.data.proposalSlug) router.push(`/propostas/${n.data.proposalSlug}`);
    // Ágora (2.8c): o debate e o grupo abrem na app.
    else if (n.data.debateSlug) router.push(debatePath(n.data.debateSlug));
    else if (n.data.groupSlug) router.push(groupPath(n.data.groupSlug));
    // Agenda (2.9c): o evento abre na app.
    else if (n.data.eventSlug) router.push(eventPath(n.data.eventSlug));
    // Voluntariado (2.10c): a oportunidade abre na app.
    else if (n.data.opportunitySlug) router.push(opportunityPath(n.data.opportunitySlug));
    else if (n.type.startsWith('membership.') && config.webUrl) {
      void Linking.openURL(`${config.webUrl}/participar/membro`);
    }
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[3],
      }}
    >
      <View style={{ gap: space[1] }}>
        <Heading level="h6">{t('title')}</Heading>
        {query.isSuccess && (
          <Body size="body-sm" muted accessibilityLiveRegion="polite">
            {t('unreadCount', { count: unread })}
          </Body>
        )}
      </View>
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isSuccess && items.length === 0 && <Body muted>{t('empty')}</Body>}
      {items.map((n) => (
        <Pressable
          key={n.id}
          accessibilityRole="button"
          accessibilityLabel={`${n.readAt ? '' : `${t('unread')}: `}${textOf(n)}`}
          onPress={() => void open(n)}
          style={({ pressed }) => ({
            gap: space[1],
            paddingVertical: space[2],
            paddingLeft: space[3],
            borderLeftWidth: 3,
            borderColor: n.readAt ? colors.border : colors['accent-secondary'],
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Body strong={!n.readAt}>{textOf(n)}</Body>
          <Body size="caption" muted>
            {formatDate(n.createdAt, locale)}
          </Body>
        </Pressable>
      ))}
      {unread > 0 && (
        <Button
          label={t('markAll')}
          variant="secondary"
          disabled={markAll.isPending}
          onPress={() => markAll.mutate()}
        />
      )}
      {config.webUrl && (
        <Pressable
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => void Linking.openURL(`${config.webUrl}/perfil/notificacoes`)}
        >
          <Body style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}>
            {t('preferencesLink')}
          </Body>
        </Pressable>
      )}
    </View>
  );
}
