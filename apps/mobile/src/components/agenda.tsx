import { ApiClientError, eventCalendarUrl } from '@republica/api-client';
import { formatDateTime, formatEventDay, formatEventWhen } from '@republica/localization/format';
import type { AgendaEvent } from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarPlus, CloudOff, MapPin, Video } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { isNetworkError, useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { AGENDA_KEY, MY_EVENTS_KEY, useMyEvents } from '@/lib/events';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { ShareButton } from './share';
import { EmptyState, ErrorState, LoadingState } from './states';
import { Body, Editorial, Heading } from './text';

/** Ecrã de um evento na app (dentro da tab Ágora). */
export const eventPath = (slug: string) => `/agora/eventos/${slug}` as const;

type View3 = 'upcoming' | 'mine' | 'past';
const REFUSALS = ['full', 'closed', 'ended', 'cancelled', 'members_only'];

/** Só ligações https abrem (a API já o garante; aqui não se confia em mais nada). */
const httpsUrl = (url: string | null) => (url && /^https:\/\//i.test(url) ? url : null);

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[2],
      }}
    >
      {children}
    </View>
  );
}

/** Etiquetas de estado (texto, nunca só a cor). */
function Chips({ event }: { event: AgendaEvent }) {
  const t = useTranslations('agenda');
  const { colors } = useTheme();
  const chips = [
    event.status === 'cancelled' && { key: 'cancelled', color: colors.danger },
    event.me?.registered && { key: 'registered', color: colors.success },
    event.registration === 'full' &&
      !event.me?.registered && { key: 'full', color: colors.warning },
    event.audience === 'members' && { key: 'membersOnly', color: colors['accent-secondary'] },
  ].filter((c): c is { key: string; color: string } => Boolean(c));
  if (chips.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {chips.map((c) => (
        <View
          key={c.key}
          style={{
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: c.color,
            paddingHorizontal: space[2],
            paddingVertical: 2,
          }}
        >
          <Body size="caption" strong style={{ color: c.color }}>
            {t(c.key)}
          </Body>
        </View>
      ))}
    </View>
  );
}

/** Onde: o local e o concelho, ou "Online". */
function usePlace() {
  const t = useTranslations('agenda');
  return (e: AgendaEvent) =>
    e.format === 'online'
      ? t('format.online')
      : [e.venue, e.municipality?.name].filter(Boolean).join(' · ');
}

/** Um evento numa lista: selo da data, título, quando, onde e estado. */
function EventItem({ event }: { event: AgendaEvent }) {
  const locale = useLocale();
  const router = useRouter();
  const place = usePlace();
  const { colors } = useTheme();
  const { day, month } = formatEventDay(event.startsAt, locale, event.timeZone);
  const Icon = event.format === 'online' ? Video : MapPin;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={event.title}
      onPress={() => router.push(eventPath(event.slug))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View
            aria-hidden
            style={{
              width: 56,
              height: 56,
              borderRadius: radius.md,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors['accent-secondary'],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Body strong style={{ color: colors['accent-secondary'] }}>
              {day}
            </Body>
            <Body size="caption" style={{ color: colors['accent-secondary'] }}>
              {month}
            </Body>
          </View>
          <View style={{ flex: 1, gap: space[1] }}>
            <Heading level="h5">{event.title}</Heading>
            <Body size="body-sm">
              {formatEventWhen(event.startsAt, event.endsAt, locale, event.timeZone)}
            </Body>
            <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
              <Icon color={colors['text-secondary']} size={14} aria-hidden />
              <Body size="caption" muted>
                {place(event)}
              </Body>
            </View>
          </View>
        </View>
        <Chips event={event} />
      </Card>
    </Pressable>
  );
}

/**
 * Agenda na Ágora (entrega 2.9c): os próximos, os meus (também sem rede, a partir da cópia
 * no dispositivo) e os passados. Cada evento abre no seu ecrã.
 */
export function AgendaScreen({ header }: { header?: ReactNode }) {
  const t = useTranslations('agenda');
  const locale = useLocale();
  const api = useApi();
  const router = useRouter();
  const { status } = useSession();
  const { colors } = useTheme();
  const [view, setView] = useState<View3>('upcoming');
  const list = useQuery({
    queryKey: [...AGENDA_KEY, view, status],
    queryFn: () => api.events.list({ when: view === 'past' ? 'past' : 'upcoming', limit: 50 }),
    enabled: view !== 'mine',
  });
  const mine = useMyEvents();

  const top = (
    <View style={{ gap: space[3], marginBottom: space[2] }}>
      {header}
      <Heading level="h4">{t('title')}</Heading>
      <Body muted>{t('intro')}</Body>
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}
      >
        {(['upcoming', 'mine', 'past'] as const).map((v) => {
          const active = v === view;
          return (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setView(v)}
              style={{
                minHeight: touchMin,
                paddingHorizontal: space[4],
                justifyContent: 'center',
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: active ? colors.accent : 'transparent',
              }}
            >
              <Body
                strong
                style={{ color: active ? colors['text-on-accent'] : colors['text-primary'] }}
              >
                {t(`tabs.${v}`)}
              </Body>
            </Pressable>
          );
        })}
      </View>
      {view === 'mine' && mine.data?.offlineSince && (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}
        >
          <CloudOff color={colors['text-secondary']} size={18} aria-hidden />
          <Body size="body-sm" style={{ flex: 1 }}>
            {t('offlineMine', { date: formatDateTime(mine.data.offlineSince, locale) ?? '' })}
          </Body>
        </View>
      )}
    </View>
  );

  if (view === 'mine' && status !== 'signedIn') {
    return (
      <View style={{ flex: 1, padding: space[4], gap: space[3] }}>
        {top}
        <Body>{t('signInMine')}</Body>
        <Button label={t('signIn')} onPress={() => router.push('/perfil')} />
      </View>
    );
  }
  const query = view === 'mine' ? mine : list;
  if (query.isPending || query.isError) {
    return (
      <View style={{ flex: 1, padding: space[4], gap: space[3] }}>
        {top}
        {query.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </View>
    );
  }
  const data = query.data.data;
  return (
    <FlatList
      data={data}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => <EventItem event={item} />}
      ListHeaderComponent={top}
      ListEmptyComponent={
        <EmptyState
          message={
            view === 'mine' ? t('emptyMine') : t(view === 'past' ? 'empty.past' : 'empty.upcoming')
          }
        />
      }
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible>
      <Body size="caption" muted>
        {label}
      </Body>
      <Body>{value}</Body>
    </View>
  );
}

/**
 * Um evento (entrega 2.9c): quando, onde, inscrição e "adicionar ao calendário" (o
 * ficheiro .ics da API, com lembretes, que o calendário do telemóvel propõe adicionar).
 */
export function EventDetail({ event: initial }: { event: AgendaEvent }) {
  const t = useTranslations('agenda');
  const locale = useLocale();
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const place = [initial.venue, initial.address, initial.municipality?.name]
    .filter(Boolean)
    .join(', ');
  const { colors } = useTheme();
  const [event, setEvent] = useState(initial);
  const [done, setDone] = useState<'ok' | 'cancelled' | null>(null);
  const registration = useMutation({
    mutationFn: (register: boolean) =>
      register ? api.me.events.register(event.id) : api.me.events.unregister(event.id),
    onSuccess: (r) => {
      setDone(r.registered ? 'ok' : 'cancelled');
      setEvent((e) => ({
        ...e,
        registered: r.registeredCount,
        spotsLeft: r.spotsLeft,
        registration:
          e.registration === 'full' && !r.registered
            ? 'open'
            : r.spotsLeft === 0
              ? 'full'
              : e.registration,
        ...(e.me && { me: { ...e.me, registered: r.registered } }),
      }));
      // Só as listas: o evento aberto já está atualizado (e não perde a mensagem).
      void client.invalidateQueries({
        queryKey: AGENDA_KEY,
        predicate: (q) => q.queryKey[1] !== 'event',
      });
      void client.invalidateQueries({ queryKey: MY_EVENTS_KEY });
    },
  });
  const failure = registration.error;
  const failureKey =
    failure instanceof ApiClientError && !isNetworkError(failure)
      ? (REFUSALS.find((r) => failure.details[0]?.issue === r) ?? 'unavailable')
      : 'unavailable';
  const stream = httpsUrl(event.streamUrl);
  const live = event.status === 'published' && event.registration !== 'ended';

  let action: ReactNode;
  if (event.status === 'cancelled') {
    action = (
      <View style={{ gap: space[1] }}>
        <Body strong>{t('registration.cancelledTitle')}</Body>
        {event.cancelReason && (
          <Body size="body-sm" muted>
            {t('registration.cancelledReason', { reason: event.cancelReason })}
          </Body>
        )}
      </View>
    );
  } else if (event.registration === 'ended') {
    action = <Body>{t('registration.ended')}</Body>;
  } else if (event.me === null) {
    action = (
      <View style={{ gap: space[2] }}>
        <Body>{t('signInRegister')}</Body>
        <Button label={t('signIn')} onPress={() => router.push('/perfil')} />
      </View>
    );
  } else if (event.me.registered) {
    action = (
      <View style={{ gap: space[2] }}>
        <Body strong style={{ color: colors.success }}>
          {t('registration.youAreIn')}
        </Body>
        <Button
          label={
            registration.isPending ? t('registration.unregistering') : t('registration.unregister')
          }
          variant="secondary"
          disabled={registration.isPending}
          onPress={() => registration.mutate(false)}
        />
      </View>
    );
  } else if (!event.me.eligible) {
    action = <Body>{t('errors.members_only')}</Body>;
  } else if (event.registration === 'open') {
    action = (
      <Button
        label={registration.isPending ? t('registration.registering') : t('registration.register')}
        disabled={registration.isPending}
        onPress={() => registration.mutate(true)}
      />
    );
  } else {
    action = (
      <Body>
        {event.registration === 'full' ? t('registration.full') : t('registration.closed')}
      </Body>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
    >
      <Editorial>{event.title}</Editorial>
      <ShareButton target={{ kind: 'event', slug: event.slug }} title={event.title} />
      {event.summary && (
        <Body size="body-lg" muted>
          {event.summary}
        </Body>
      )}
      <Chips event={event} />

      <Card>
        <Heading level="h5">{t('registration.title')}</Heading>
        {action}
        {done && (
          <Body size="body-sm" accessibilityLiveRegion="polite" style={{ color: colors.success }}>
            {done === 'ok' ? t('registration.done') : t('registration.removed')}
          </Body>
        )}
        {registration.isError && (
          <Body size="body-sm" accessibilityRole="alert" style={{ color: colors.danger }}>
            {isNetworkError(failure) ? t('offlineRegister') : t(`errors.${failureKey}`)}
          </Body>
        )}
        {live && (
          <Pressable
            accessibilityRole="link"
            accessibilityHint={t('registration.addToCalendarHint')}
            onPress={() => void Linking.openURL(eventCalendarUrl(config.apiUrl, event.slug))}
            style={{
              minHeight: touchMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            <CalendarPlus color={colors['accent-secondary']} size={18} aria-hidden />
            <Body
              strong
              style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
            >
              {t('registration.addToCalendar')}
            </Body>
          </Pressable>
        )}
        <Body size="caption" muted>
          {t('registration.privacy')}
        </Body>
      </Card>

      <Card>
        <Heading level="h5">{t('facts.title')}</Heading>
        <Fact
          label={t('facts.when')}
          value={formatEventWhen(event.startsAt, event.endsAt, locale, event.timeZone)}
        />
        <Fact label={t('facts.format')} value={t(`format.${event.format}`)} />
        {place && <Fact label={t('facts.where')} value={place} />}
        <Fact
          label={t('facts.places')}
          value={
            event.capacity === null
              ? t('facts.unlimited')
              : t('spots', { count: event.spotsLeft ?? 0 })
          }
        />
        <Fact
          label={t('facts.audience')}
          value={event.audience === 'members' ? t('facts.members') : t('facts.everyone')}
        />
        {stream && (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(stream)}
            style={{ minHeight: touchMin, justifyContent: 'center' }}
          >
            <Body
              strong
              style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
            >
              {t('facts.streamLink')}
            </Body>
          </Pressable>
        )}
        <Body size="caption" muted>
          {t('registeredCount', { count: event.registered })}
        </Body>
      </Card>

      {event.description
        ?.split(/\n{2,}/)
        .filter(Boolean)
        .map((p, i) => (
          <Body key={i}>{p.trim()}</Body>
        ))}
    </ScrollView>
  );
}
