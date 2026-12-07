import { ApiClientError } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import {
  DEBATE_BODY_MAX,
  DEBATE_TITLE_MAX,
  GROUP_DESCRIPTION_MAX,
  GROUP_NAME_MAX,
  debateCreateSchema,
  groupCreateSchema,
  type Debate,
  type DebateSummary,
  type Group,
} from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, BellRing, MessageSquare, ThumbsUp, Users } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { isNetworkError, useApi } from '@/lib/api';
import { useSession } from '@/lib/session';
import { radius, space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { CommentsSection, ReportPanel, TextAction } from './comments';
import { Field } from './field';
import { ShareButton } from './share';
import { EmptyState, ErrorState, LoadingState } from './states';
import { Body, Editorial, Heading } from './text';

/** Chave das consultas da Ágora (2.8c): sair da sessão não mistura o estado pessoal. */
export const AGORA_KEY = ['agora'] as const;
export const debatePath = (slug: string) => `/agora/debates/${slug}` as const;
export const groupPath = (slug: string) => `/agora/grupos/${slug}` as const;

type Sort = 'active' | 'recent';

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

/** Separadores em forma de pílula (ordenar a lista). */
function Pills<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { key: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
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
              {item.label}
            </Body>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Botão de alternar (apoiar, seguir, entrar no grupo): estado anunciado e área de toque. */
function Toggle({
  label,
  active,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  active: boolean;
  icon: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touchMin,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        paddingHorizontal: space[3],
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: active ? colors.accent : colors.border,
        backgroundColor: active ? colors.accent : 'transparent',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {icon}
      <Body strong style={{ color: active ? colors['text-on-accent'] : colors['text-primary'] }}>
        {label}
      </Body>
    </Pressable>
  );
}

/** Nome de quem escreveu (conta eliminada ou sem nome têm o seu texto). */
function useAuthorName() {
  const t = useTranslations('comments');
  return (author: { displayName: string | null } | null) =>
    author ? (author.displayName ?? t('noName')) : t('deletedAuthor');
}

/** Erro da API → chave de `agora.errors.*`. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError) || isNetworkError(e)) return 'unavailable';
  if (e.code === 'RATE_LIMITED') return 'rateLimited';
  if (e.details.some((d) => d.issue === 'not_member')) return 'notMember';
  if (e.code === 'FORBIDDEN') return 'forbidden';
  return 'unavailable';
}

/** Um debate numa lista: abre o ecrã do debate. */
function DebateItem({ d, showGroup = true }: { d: DebateSummary; showGroup?: boolean }) {
  const t = useTranslations('agora.debates');
  const locale = useLocale();
  const router = useRouter();
  const author = useAuthorName();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={d.title}
      onPress={() => router.push(debatePath(d.slug))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h5">{d.title}</Heading>
        <Body size="body-sm" muted numberOfLines={2}>
          {d.excerpt}
        </Body>
        <Body size="caption" muted>
          {t('by', { name: author(d.author) })} ·{' '}
          {t('lastActivity', { date: formatDate(d.lastActivityAt, locale) ?? '' })}
        </Body>
        {showGroup && d.group && (
          <Body size="caption" strong style={{ color: colors['accent-secondary'] }}>
            {t('inGroup', { name: d.group.name })}
          </Body>
        )}
        <View style={{ flexDirection: 'row', gap: space[4], alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
            <MessageSquare color={colors['text-secondary']} size={14} aria-hidden />
            <Body size="caption" muted>
              {t('comments', { count: d.commentCount })}
            </Body>
          </View>
          <View style={{ flexDirection: 'row', gap: space[1], alignItems: 'center' }}>
            <ThumbsUp color={colors['text-secondary']} size={14} aria-hidden />
            <Body size="caption" muted>
              {t('supports', { count: d.supportCount })}
            </Body>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

/**
 * Debates na Ágora (entrega 2.8c): com atividade ou mais recentes; abrir um debate (com
 * sessão) e ir para os grupos.
 */
export function DebatesScreen({ header }: { header?: ReactNode }) {
  const t = useTranslations('agora');
  const api = useApi();
  const router = useRouter();
  const { status } = useSession();
  const [sort, setSort] = useState<Sort>('active');
  const query = useQuery({
    queryKey: [...AGORA_KEY, 'debates', sort, status],
    queryFn: () => api.debates.list({ sort, limit: 50 }),
  });

  const top = (
    <View style={{ gap: space[3], marginBottom: space[2] }}>
      {header}
      <Heading level="h4">{t('debates.title')}</Heading>
      <Body muted>{t('debates.intro')}</Body>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        <Button
          label={t('openDebate')}
          onPress={() => router.push(status === 'signedIn' ? '/agora/debates/novo' : '/perfil')}
          accessibilityHint={status === 'signedIn' ? undefined : t('debate.signInToAct')}
        />
        <Button
          label={t('hub.allGroups')}
          variant="secondary"
          onPress={() => router.push('/agora/grupos')}
        />
      </View>
      <Pills
        label={t('debates.sort.label')}
        value={sort}
        onChange={setSort}
        items={[
          { key: 'active', label: t('debates.sort.active') },
          { key: 'recent', label: t('debates.sort.recent') },
        ]}
      />
    </View>
  );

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
  return (
    <FlatList
      data={query.data.data}
      keyExtractor={(d) => d.id}
      renderItem={({ item }) => <DebateItem d={item} />}
      ListHeaderComponent={top}
      ListEmptyComponent={<EmptyState message={t('debates.empty')} />}
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}

/** Apoiar e seguir: muda logo; se a API recusar (ou sem rede), volta atrás com aviso. */
function DebateToggles({ debate }: { debate: Debate }) {
  const t = useTranslations('agora');
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const signedIn = debate.me !== null;
  const [state, setState] = useState({
    endorsed: debate.me?.endorsed ?? false,
    supportCount: debate.supportCount,
    following: debate.me?.following ?? false,
    followerCount: debate.followerCount,
  });
  const [error, setError] = useState(false);
  // O valor pretendido vai no pedido: a atualização otimista muda o estado antes do envio.
  const toggle = useMutation({
    mutationFn: async ({ what, on }: { what: 'endorse' | 'follow'; on: boolean }) => {
      const me = api.me.debates;
      if (what === 'endorse') return on ? me.endorse(debate.id) : me.withdraw(debate.id);
      return on ? me.follow(debate.id) : me.unfollow(debate.id);
    },
    onMutate: ({ what, on }) => {
      const previous = state;
      setError(false);
      setState(
        what === 'endorse'
          ? {
              ...state,
              endorsed: on,
              supportCount: state.supportCount + (on ? 1 : -1),
            }
          : {
              ...state,
              following: on,
              followerCount: state.followerCount + (on ? 1 : -1),
            },
      );
      return { previous };
    },
    onError: (_e, _vars, context) => {
      if (context) setState(context.previous);
      setError(true);
    },
    onSuccess: (next) => {
      setState((s) => ({ ...s, ...next }));
      void client.invalidateQueries({ queryKey: [...AGORA_KEY, 'debates'] });
    },
  });
  const press = (what: 'endorse' | 'follow') =>
    signedIn
      ? toggle.mutate({ what, on: what === 'endorse' ? !state.endorsed : !state.following })
      : router.push('/perfil');
  const iconColor = (active: boolean) => (active ? colors['text-on-accent'] : colors.accent);

  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', gap: space[3], flexWrap: 'wrap' }}>
        <Toggle
          label={state.endorsed ? t('debate.endorsed') : t('debate.endorse')}
          active={state.endorsed}
          disabled={toggle.isPending}
          onPress={() => press('endorse')}
          icon={<ThumbsUp color={iconColor(state.endorsed)} size={18} aria-hidden />}
        />
        <Toggle
          label={state.following ? t('debate.following') : t('debate.follow')}
          active={state.following}
          disabled={toggle.isPending}
          onPress={() => press('follow')}
          icon={
            state.following ? (
              <BellRing color={iconColor(true)} size={18} aria-hidden />
            ) : (
              <Bell color={iconColor(false)} size={18} aria-hidden />
            )
          }
        />
      </View>
      <Body size="body-sm" muted accessibilityLiveRegion="polite">
        {t('debates.supports', { count: state.supportCount })} ·{' '}
        {t('debates.followers', { count: state.followerCount })}
      </Body>
      <Body size="caption" muted>
        {signedIn ? t('debate.followNote') : t('debate.signInToAct')}
      </Body>
      {error && (
        <Body size="caption" accessibilityRole="alert" style={{ color: colors.danger }}>
          {t('debate.error')}
        </Body>
      )}
    </View>
  );
}

/**
 * Um debate (entrega 2.8c): texto, apoiar, seguir (aviso de cada comentário novo),
 * denunciar, apagar (quem o abriu) e comentários. Ocultado ou apagado: fica o aviso.
 */
export function DebateDetail({ debate: d }: { debate: Debate }) {
  const t = useTranslations('agora');
  const tComments = useTranslations('comments');
  const tReasons = useTranslations('comments.categories');
  const locale = useLocale();
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const author = useAuthorName();
  const { colors } = useTheme();
  const [panel, setPanel] = useState<'none' | 'delete' | 'report'>('none');
  const [reported, setReported] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.me.debates.remove(d.id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: AGORA_KEY });
      router.back();
    },
  });
  const visible = d.status === 'visible';

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
    >
      <Editorial>{d.title}</Editorial>
      <ShareButton target={{ kind: 'debate', slug: d.slug }} title={d.title} />
      <View style={{ gap: space[1] }}>
        <Body size="caption" muted>
          {t('debates.by', { name: author(d.author) })} ·{' '}
          {t('debates.started', { date: formatDate(d.createdAt, locale) ?? '' })}
        </Body>
        {d.group && (
          <Pressable
            accessibilityRole="link"
            onPress={() => d.group && router.push(groupPath(d.group.slug))}
            style={{ minHeight: touchMin, justifyContent: 'center' }}
          >
            <Body
              size="body-sm"
              strong
              style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
            >
              {t('debates.inGroup', { name: d.group.name })}
            </Body>
          </Pressable>
        )}
      </View>

      {!visible ? (
        <Card>
          <Body>{d.status === 'hidden' ? t('debates.hidden') : t('debates.deleted')}</Body>
          {d.status === 'hidden' && d.hiddenReason && (
            <Body size="body-sm" muted>
              {t('debates.hiddenReason', { reason: tReasons(d.hiddenReason) })}
            </Body>
          )}
        </Card>
      ) : (
        <>
          {d.body
            ?.split(/\n{2,}/)
            .filter(Boolean)
            .map((p, i) => (
              <Body key={i}>{p.trim()}</Body>
            ))}
          <DebateToggles debate={d} />
          <View style={{ flexDirection: 'row', gap: space[4], flexWrap: 'wrap' }}>
            {d.me && !d.me.mine && !reported && (
              <TextAction
                label={t('debate.report')}
                onPress={() => setPanel(panel === 'report' ? 'none' : 'report')}
              />
            )}
            {d.me?.mine && (
              <TextAction
                label={t('debate.delete')}
                onPress={() => setPanel(panel === 'delete' ? 'none' : 'delete')}
              />
            )}
          </View>
          {panel === 'report' && (
            <ReportPanel
              target={{ debateId: d.id }}
              title={t('debate.reportTitle')}
              onDone={() => {
                setReported(true);
                setPanel('none');
              }}
            />
          )}
          {reported && (
            <Body size="body-sm" accessibilityLiveRegion="polite" style={{ color: colors.success }}>
              {tComments('reported')}
            </Body>
          )}
          {panel === 'delete' && (
            <View style={{ gap: space[2] }}>
              <Body size="body-sm">{t('debate.deleteConfirm')}</Body>
              <Button
                label={remove.isPending ? t('debate.deleting') : t('debate.deleteYes')}
                variant="secondary"
                disabled={remove.isPending}
                onPress={() => remove.mutate()}
              />
              {remove.isError && (
                <Body size="caption" accessibilityRole="alert" style={{ color: colors.danger }}>
                  {t('errors.unavailable')}
                </Body>
              )}
            </View>
          )}
          <CommentsSection slug={d.slug} debateId={d.id} />
        </>
      )}
    </ScrollView>
  );
}

/** Abrir um debate (2.8c): título e texto, opcionalmente num grupo de que faço parte. */
export function NewDebateForm({ group }: { group: { id: string; name: string } | null }) {
  const t = useTranslations('agora');
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [fields, setFields] = useState<{ title?: string; body?: string }>({});
  const create = useMutation({
    mutationFn: () =>
      api.me.debates.create({
        title: title.trim(),
        body: body.trim(),
        ...(group && { groupId: group.id }),
      }),
    onSuccess: async (d) => {
      await client.invalidateQueries({ queryKey: AGORA_KEY });
      router.replace(debatePath(d.slug));
    },
  });

  function submit() {
    const parsed = debateCreateSchema.safeParse({ title, body });
    if (!parsed.success) {
      const next: typeof fields = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'title' && !next.title) {
          next.title =
            issue.code === 'too_big'
              ? t('errors.titleLong', { max: DEBATE_TITLE_MAX })
              : t('errors.titleShort');
        }
        if (field === 'body' && !next.body) {
          next.body =
            issue.code === 'too_big'
              ? t('errors.bodyLong', { max: DEBATE_BODY_MAX })
              : t('errors.bodyEmpty');
        }
      }
      return setFields(next);
    }
    setFields({});
    create.mutate();
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
      keyboardShouldPersistTaps="handled"
    >
      <Heading level="h4">{t('form.title')}</Heading>
      <Body muted>{t('form.intro')}</Body>
      {group && <Body>{t('form.inGroup', { name: group.name })}</Body>}
      <Field
        label={t('form.debateTitle')}
        hint={t('form.debateTitleHint', { max: DEBATE_TITLE_MAX })}
        value={title}
        onChangeText={setTitle}
        maxLength={DEBATE_TITLE_MAX}
        error={fields.title}
      />
      <Field
        label={t('form.body')}
        hint={t('form.bodyHint', { max: DEBATE_BODY_MAX })}
        value={body}
        onChangeText={setBody}
        maxLength={DEBATE_BODY_MAX}
        multiline
        style={{ minHeight: 160, textAlignVertical: 'top', paddingTop: space[2] }}
        error={fields.body}
      />
      {create.isError && (
        <Body accessibilityRole="alert" style={{ color: colors.danger }}>
          {t(`errors.${errorKey(create.error)}`)}
        </Body>
      )}
      <Button
        label={create.isPending ? t('form.pending') : t('form.submit')}
        disabled={create.isPending}
        onPress={submit}
      />
    </ScrollView>
  );
}

/** Um grupo numa lista: abre o ecrã do grupo. */
function GroupItem({ g }: { g: Group }) {
  const t = useTranslations('agora.groups');
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={g.name}
      onPress={() => router.push(groupPath(g.slug))}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <Heading level="h5">{g.name}</Heading>
        <Body size="body-sm" muted numberOfLines={3}>
          {g.description}
        </Body>
        <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
          <Users color={colors['text-secondary']} size={14} aria-hidden />
          <Body size="caption" muted>
            {t('members', { count: g.memberCount })} · {t('debates', { count: g.debateCount })}
          </Body>
        </View>
        {g.me?.member && (
          <Body size="caption" strong style={{ color: colors.success }}>
            {t('youAreIn')}
          </Body>
        )}
      </Card>
    </Pressable>
  );
}

/** Grupos (2.8c): de qualquer tema; criar fica para quem tem permissão (a API decide). */
export function GroupsScreen() {
  const t = useTranslations('agora');
  const api = useApi();
  const router = useRouter();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...AGORA_KEY, 'groups', status],
    queryFn: () => api.groups.list({ limit: 50 }),
  });

  const top = (
    <View style={{ gap: space[3], marginBottom: space[2] }}>
      <Body muted>{t('groups.intro')}</Body>
      <Button
        label={t('createGroup')}
        variant="secondary"
        onPress={() => router.push(status === 'signedIn' ? '/agora/grupos/novo' : '/perfil')}
        accessibilityHint={status === 'signedIn' ? undefined : t('debate.signInToAct')}
      />
    </View>
  );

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
  return (
    <FlatList
      data={query.data.data}
      keyExtractor={(g) => g.id}
      renderItem={({ item }) => <GroupItem g={item} />}
      ListHeaderComponent={top}
      ListEmptyComponent={<EmptyState message={t('groups.empty')} />}
      ItemSeparatorComponent={() => <View style={{ height: space[3] }} />}
      contentContainerStyle={{ padding: space[4] }}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    />
  );
}

/**
 * Um grupo (2.8c): descrição, entrar e sair, denunciar, os debates do grupo e, para quem
 * faz parte, abrir um debate nele.
 */
export function GroupDetail({ group }: { group: Group }) {
  const t = useTranslations('agora');
  const tComments = useTranslations('comments');
  const locale = useLocale();
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const author = useAuthorName();
  const { status } = useSession();
  const { colors } = useTheme();
  const [g, setG] = useState(group);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const member = g.me?.member ?? false;
  const membership = useMutation({
    mutationFn: () => (member ? api.me.groups.leave(g.id) : api.me.groups.join(g.id)),
    onSuccess: (next) => {
      setG(next);
      void client.invalidateQueries({ queryKey: AGORA_KEY });
    },
  });
  const debates = useQuery({
    queryKey: [...AGORA_KEY, 'debates', 'group', g.slug, status],
    queryFn: () => api.debates.list({ group: g.slug, sort: 'active', limit: 50 }),
  });

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
    >
      <Editorial>{g.name}</Editorial>
      <Body>{g.description}</Body>
      <Body size="caption" muted>
        {t('groups.members', { count: g.memberCount })} ·{' '}
        {t('groups.debates', { count: g.debateCount })} ·{' '}
        {t('groups.createdBy', { name: author(g.creator) })}{' '}
        {t('groups.createdOn', { date: formatDate(g.createdAt, locale) ?? '' })}
      </Body>

      <Card>
        {g.me === null ? (
          <>
            <Body>{t('debate.signInToAct')}</Body>
            <Button label={t('groups.join')} onPress={() => router.push('/perfil')} />
          </>
        ) : (
          <>
            {member && (
              <Body strong style={{ color: colors.success }}>
                {g.me.role === 'owner' ? t('groups.owner') : t('groups.joined')}
              </Body>
            )}
            {member && (
              <Button
                label={t('groups.openDebateHere')}
                onPress={() => router.push(`/agora/debates/novo?grupo=${g.slug}`)}
              />
            )}
            <Button
              label={
                membership.isPending
                  ? t('groups.saving')
                  : member
                    ? t('groups.leave')
                    : t('groups.join')
              }
              variant={member ? 'secondary' : 'primary'}
              disabled={membership.isPending}
              onPress={() => membership.mutate()}
            />
            {membership.isError && (
              <Body size="caption" accessibilityRole="alert" style={{ color: colors.danger }}>
                {t('errors.unavailable')}
              </Body>
            )}
            {g.me.role !== 'owner' && !reported && (
              <TextAction label={t('groups.report')} onPress={() => setReporting(!reporting)} />
            )}
            {reporting && (
              <ReportPanel
                target={{ groupId: g.id }}
                title={t('groups.reportTitle')}
                onDone={() => {
                  setReported(true);
                  setReporting(false);
                }}
              />
            )}
            {reported && (
              <Body
                size="body-sm"
                accessibilityLiveRegion="polite"
                style={{ color: colors.success }}
              >
                {tComments('reported')}
              </Body>
            )}
          </>
        )}
      </Card>

      <Heading level="h5">{t('groups.groupDebates')}</Heading>
      {debates.isPending ? (
        <LoadingState />
      ) : debates.isError ? (
        <ErrorState error={debates.error} onRetry={() => void debates.refetch()} />
      ) : debates.data.data.length === 0 ? (
        <EmptyState message={t('debates.emptyGroup')} />
      ) : (
        debates.data.data.map((d) => <DebateItem key={d.id} d={d} showGroup={false} />)
      )}
    </ScrollView>
  );
}

/** Criar um grupo (2.8c): nome e descrição; sem permissão, a API recusa e explica-se. */
export function NewGroupForm() {
  const t = useTranslations('agora');
  const api = useApi();
  const router = useRouter();
  const client = useQueryClient();
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<{ name?: string; description?: string }>({});
  const create = useMutation({
    mutationFn: () => api.me.groups.create({ name: name.trim(), description: description.trim() }),
    onSuccess: async (g) => {
      await client.invalidateQueries({ queryKey: AGORA_KEY });
      router.replace(groupPath(g.slug));
    },
  });
  const error = create.isError ? errorKey(create.error) : null;

  function submit() {
    const parsed = groupCreateSchema.safeParse({ name, description });
    if (!parsed.success) {
      const next: typeof fields = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'name' && !next.name) {
          next.name =
            issue.code === 'too_big'
              ? t('errors.nameLong', { max: GROUP_NAME_MAX })
              : t('errors.nameShort');
        }
        if (field === 'description' && !next.description) {
          next.description =
            issue.code === 'too_big'
              ? t('errors.descriptionLong', { max: GROUP_DESCRIPTION_MAX })
              : t('errors.descriptionEmpty');
        }
      }
      return setFields(next);
    }
    setFields({});
    create.mutate();
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
      keyboardShouldPersistTaps="handled"
    >
      <Heading level="h4">{t('form.createGroupTitle')}</Heading>
      <Body muted>{t('form.createGroupIntro')}</Body>
      <Field
        label={t('form.groupName')}
        hint={t('form.groupNameHint', { max: GROUP_NAME_MAX })}
        value={name}
        onChangeText={setName}
        maxLength={GROUP_NAME_MAX}
        error={fields.name}
      />
      <Field
        label={t('form.description')}
        hint={t('form.descriptionHint', { max: GROUP_DESCRIPTION_MAX })}
        value={description}
        onChangeText={setDescription}
        maxLength={GROUP_DESCRIPTION_MAX}
        multiline
        style={{ minHeight: 120, textAlignVertical: 'top', paddingTop: space[2] }}
        error={fields.description}
      />
      {error && (
        <Body accessibilityRole="alert" style={{ color: colors.danger }}>
          {t(`errors.${error === 'forbidden' ? 'membersOnly' : error}`)}
        </Body>
      )}
      <Button
        label={create.isPending ? t('form.createPending') : t('form.createSubmit')}
        disabled={create.isPending}
        onPress={submit}
      />
    </ScrollView>
  );
}
