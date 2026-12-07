import { ApiClientError } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import {
  Button,
  buttonVariants,
  cn,
  EmptyState,
  FormMessage,
  LoadingState,
  TextAreaField,
  TextField,
} from '@republica/ui';
import {
  DEBATE_BODY_MAX,
  DEBATE_TITLE_MAX,
  GROUP_DESCRIPTION_MAX,
  GROUP_NAME_MAX,
  debateCreateSchema,
  groupCreateSchema,
  slugSchema,
  type Debate,
  type DebateSummary,
  type Group,
} from '@republica/validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Bell, BellRing, MessageSquarePlus, ThumbsUp, Users } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { CommentsSection, ReportForm, textAction } from '@/components/comments';
import { LoadError } from '@/components/content';
import { CopyLinkButton } from '@/components/copy-link';
import { useApi } from '@/lib/api';
import { useFlag, useFlags } from '@/lib/flags';
import { useSession } from '@/lib/session';

/** Ágora no computador (entrega 2.8c): debates e grupos, com a mesma API da web. */
const KEY = ['agora'] as const;
type Sort = 'active' | 'recent';

/** Nome de quem escreveu (conta eliminada ou sem nome têm o seu texto). */
function useAuthorName() {
  const t = useTranslations('comments');
  return (author: { displayName: string | null } | null) =>
    author ? (author.displayName ?? t('noName')) : t('deletedAuthor');
}

/** Erro da API → chave de `agora.errors.*`. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError) || e.code === 'NETWORK_ERROR') return 'unavailable';
  if (e.code === 'RATE_LIMITED') return 'rateLimited';
  if (e.details.some((d) => d.issue === 'not_member')) return 'notMember';
  if (e.code === 'FORBIDDEN') return 'forbidden';
  return 'unavailable';
}

/** Só com a flag `agora`: enquanto carrega, o estado de carregamento; sem ela, o aviso. */
function AgoraGate({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const flags = useFlags();
  const enabled = useFlag('agora');
  if (flags.isPending) return <LoadingState label={t('states.loading')} className="m-8" />;
  if (!enabled) return <EmptyState message={t('agora.debates.empty')} className="m-8" />;
  return <>{children}</>;
}

function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex max-w-3xl flex-col gap-6 p-8">{children}</div>;
}

/** Ecrã que exige sessão: explica porquê e leva ao login. */
function SignInFirst() {
  const t = useTranslations('agora');
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl bg-card p-6 shadow-sm">
      <p className="text-body text-fg">{t('debate.signInToAct')}</p>
      <Link to="/entrar" className={buttonVariants()}>
        {t('signIn')}
      </Link>
    </div>
  );
}

function DebateItem({ d, showGroup = true }: { d: DebateSummary; showGroup?: boolean }) {
  const t = useTranslations('agora.debates');
  const locale = useLocale();
  const author = useAuthorName();
  return (
    <article
      aria-labelledby={`debate-${d.id}`}
      className="flex flex-col gap-2 rounded-xl bg-card p-6 shadow-sm"
    >
      <h2 id={`debate-${d.id}`} className="font-heading text-h5 text-fg">
        <Link to="/debates/$slug" params={{ slug: d.slug }} className="hover:underline">
          {d.title}
        </Link>
      </h2>
      <p className="line-clamp-2 text-body-sm text-fg-muted">{d.excerpt}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-muted">
        <span>{t('by', { name: author(d.author) })}</span>
        {showGroup && d.group && (
          <Link
            to="/grupos/$slug"
            params={{ slug: d.group.slug }}
            className="font-semibold text-link hover:underline"
          >
            {t('inGroup', { name: d.group.name })}
          </Link>
        )}
        <span>{t('lastActivity', { date: formatDate(d.lastActivityAt, locale) ?? '' })}</span>
        <span>{t('comments', { count: d.commentCount })}</span>
        <span>{t('supports', { count: d.supportCount })}</span>
      </p>
    </article>
  );
}

/** Rota /debates (2.8c): com atividade ou mais recentes. Só com a flag `agora`. */
export function DebatesPage() {
  const t = useTranslations('agora');
  const ts = useTranslations('states');
  const api = useApi();
  const { status } = useSession();
  const [sort, setSort] = useState<Sort>('active');
  const list = useQuery({
    queryKey: [...KEY, 'debates', sort, status],
    queryFn: () => api.debates.list({ sort, limit: 50 }),
  });

  return (
    <AgoraGate>
      <Page>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('debates.title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('debates.intro')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/debates/novo" className={buttonVariants({ className: 'gap-2' })}>
            <MessageSquarePlus aria-hidden className="size-4" />
            {t('openDebate')}
          </Link>
          <Link
            to="/grupos"
            className={buttonVariants({ variant: 'secondary', className: 'gap-2' })}
          >
            <Users aria-hidden className="size-4" />
            {t('hub.allGroups')}
          </Link>
        </div>
        <div role="group" aria-label={t('debates.sort.label')} className="flex flex-wrap gap-2">
          {(['active', 'recent'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === sort}
              onClick={() => setSort(s)}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                s === sort ? 'border-brand bg-brand text-on-brand' : 'border-line text-fg',
              )}
            >
              {t(`debates.sort.${s}`)}
            </button>
          ))}
        </div>
        {list.isPending ? (
          <LoadingState label={ts('loading')} />
        ) : list.isError ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.data.length === 0 ? (
          <EmptyState message={t('debates.empty')} />
        ) : (
          <ul className="flex flex-col gap-4">
            {list.data.data.map((d) => (
              <li key={d.id}>
                <DebateItem d={d} />
              </li>
            ))}
          </ul>
        )}
      </Page>
    </AgoraGate>
  );
}

/** Apoiar e seguir: muda logo; se a API recusar (ou sem rede), volta atrás com aviso. */
function DebateToggles({ debate }: { debate: Debate }) {
  const t = useTranslations('agora');
  const api = useApi();
  const client = useQueryClient();
  const [state, setState] = useState({
    endorsed: debate.me?.endorsed ?? false,
    supportCount: debate.supportCount,
    following: debate.me?.following ?? false,
    followerCount: debate.followerCount,
  });
  // O valor pretendido vai no pedido: a atualização otimista muda o estado antes do envio.
  const toggle = useMutation({
    mutationFn: async ({ what, on }: { what: 'endorse' | 'follow'; on: boolean }) => {
      const me = api.me.debates;
      if (what === 'endorse') return on ? me.endorse(debate.id) : me.withdraw(debate.id);
      return on ? me.follow(debate.id) : me.unfollow(debate.id);
    },
    onMutate: ({ what, on }) => {
      const previous = state;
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
    },
    onSuccess: (next) => {
      setState((s) => ({ ...s, ...next }));
      void client.invalidateQueries({ queryKey: [...KEY, 'debates'] });
    },
  });
  const button = (active: boolean) =>
    cn(buttonVariants({ variant: active ? 'primary' : 'secondary', size: 'sm' }), 'gap-2');
  const counts = (
    <p className="text-body-sm text-fg-muted" aria-live="polite">
      {t('debates.supports', { count: state.supportCount })}
      {' · '}
      {t('debates.followers', { count: state.followerCount })}
    </p>
  );

  if (!debate.me) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/entrar" className={button(false)}>
            <ThumbsUp aria-hidden className="size-4" />
            {t('debate.endorse')}
            <span className="sr-only"> — {t('debate.signInToAct')}</span>
          </Link>
          <Link to="/entrar" className={button(false)}>
            <Bell aria-hidden className="size-4" />
            {t('debate.follow')}
            <span className="sr-only"> — {t('debate.signInToAct')}</span>
          </Link>
        </div>
        {counts}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-pressed={state.endorsed}
          disabled={toggle.isPending}
          className={button(state.endorsed)}
          onClick={() => toggle.mutate({ what: 'endorse', on: !state.endorsed })}
        >
          <ThumbsUp aria-hidden className="size-4" />
          {state.endorsed ? t('debate.endorsed') : t('debate.endorse')}
        </button>
        <button
          type="button"
          aria-pressed={state.following}
          disabled={toggle.isPending}
          className={button(state.following)}
          onClick={() => toggle.mutate({ what: 'follow', on: !state.following })}
        >
          {state.following ? (
            <BellRing aria-hidden className="size-4" />
          ) : (
            <Bell aria-hidden className="size-4" />
          )}
          {state.following ? t('debate.following') : t('debate.follow')}
        </button>
      </div>
      {counts}
      <p className="text-caption text-fg-muted">{t('debate.followNote')}</p>
      {toggle.isError && (
        <p role="alert" className="text-caption font-semibold text-negative">
          {t('debate.error')}
        </p>
      )}
    </div>
  );
}

/** O debate carregado: texto, ações e comentários (ou o aviso, se ocultado ou apagado). */
export function DebateView({ debate: d }: { debate: Debate }) {
  const t = useTranslations('agora');
  const tComments = useTranslations('comments');
  const tReasons = useTranslations('comments.categories');
  const locale = useLocale();
  const api = useApi();
  const client = useQueryClient();
  const navigate = useNavigate();
  const author = useAuthorName();
  const [reported, setReported] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.me.debates.remove(d.id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: KEY });
      await navigate({ to: '/debates' });
    },
  });
  const visible = d.status === 'visible';

  return (
    <Page>
      <div className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{d.title}</h1>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-muted">
          <span>{t('debates.by', { name: author(d.author) })}</span>
          {d.group && (
            <Link
              to="/grupos/$slug"
              params={{ slug: d.group.slug }}
              className="font-semibold text-link hover:underline"
            >
              {t('debates.inGroup', { name: d.group.name })}
            </Link>
          )}
          <span>{t('debates.started', { date: formatDate(d.createdAt, locale) ?? '' })}</span>
        </p>
        <CopyLinkButton target={{ kind: 'debate', slug: d.slug }} />
      </div>

      {!visible ? (
        <div className="flex flex-col gap-1 rounded-xl bg-card p-6 shadow-sm">
          <p className="text-body text-fg">
            {d.status === 'hidden' ? t('debates.hidden') : t('debates.deleted')}
          </p>
          {d.status === 'hidden' && d.hiddenReason && (
            <p className="text-body-sm text-fg-muted">
              {t('debates.hiddenReason', { reason: tReasons(d.hiddenReason) })}
            </p>
          )}
        </div>
      ) : (
        <>
          <p className="text-body whitespace-pre-line text-fg">{d.body}</p>
          <DebateToggles debate={d} />
          <div className="flex flex-wrap items-start gap-x-6">
            {d.me && !d.me.mine && !reported && (
              <details>
                <summary className={`${textAction} cursor-pointer`}>{t('debate.report')}</summary>
                <ReportForm
                  target={{ debateId: d.id }}
                  title={t('debate.reportTitle')}
                  onDone={() => setReported(true)}
                />
              </details>
            )}
            {d.me?.mine && (
              <details>
                <summary className={`${textAction} cursor-pointer`}>{t('debate.delete')}</summary>
                <div className="flex flex-col gap-2 py-2">
                  <p className="text-body-sm text-fg">{t('debate.deleteConfirm')}</p>
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={remove.isPending}
                      onClick={() => remove.mutate()}
                    >
                      {t('debate.deleteYes')}
                    </Button>
                  </div>
                  {remove.isError && (
                    <FormMessage tone="error">{t('errors.unavailable')}</FormMessage>
                  )}
                </div>
              </details>
            )}
          </div>
          {reported && <FormMessage tone="success">{tComments('reported')}</FormMessage>}
          <CommentsSection slug={d.slug} debateId={d.id} />
        </>
      )}
    </Page>
  );
}

/** Rota /debates/$slug (2.8c). O slug é validado antes de qualquer pedido. */
export function DebatePage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/debates/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...KEY, 'debate', slug, status],
    queryFn: () => api.debates.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);

  return (
    <AgoraGate>
      {notFound ? (
        <EmptyState message={t('agora.debates.notFound')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <DebateView key={query.dataUpdatedAt} debate={query.data} />
      )}
    </AgoraGate>
  );
}

/** Formulário de abrir um debate (opcionalmente num grupo de que faço parte). */
function DebateForm({ group }: { group: { id: string; name: string } | null }) {
  const t = useTranslations('agora');
  const api = useApi();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [fields, setFields] = useState<{ title?: string; body?: string }>({});
  const create = useMutation({
    mutationFn: (input: { title: string; body: string }) =>
      api.me.debates.create({ ...input, ...(group && { groupId: group.id }) }),
    onSuccess: async (d) => {
      await client.invalidateQueries({ queryKey: KEY });
      await navigate({ to: '/debates/$slug', params: { slug: d.slug } });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = { title: String(data.get('title') ?? ''), body: String(data.get('body') ?? '') };
    const parsed = debateCreateSchema.safeParse(input);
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
    create.mutate({ title: parsed.data.title, body: parsed.data.body });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {create.isError && (
        <FormMessage tone="error">{t(`errors.${errorKey(create.error)}`)}</FormMessage>
      )}
      {group && <p className="text-body-sm text-fg">{t('form.inGroup', { name: group.name })}</p>}
      <TextField
        name="title"
        label={t('form.debateTitle')}
        hint={t('form.debateTitleHint', { max: DEBATE_TITLE_MAX })}
        maxLength={DEBATE_TITLE_MAX}
        error={fields.title}
        required
      />
      <TextAreaField
        name="body"
        label={t('form.body')}
        hint={t('form.bodyHint', { max: DEBATE_BODY_MAX })}
        rows={10}
        maxLength={DEBATE_BODY_MAX}
        error={fields.body}
        required
      />
      <div>
        <Button type="submit" loading={create.isPending}>
          {create.isPending ? t('form.pending') : t('form.submit')}
        </Button>
      </div>
    </form>
  );
}

/** Rota /debates/novo (2.8c): qualquer conta abre um debate. */
export function NewDebatePage() {
  const t = useTranslations('agora');
  const { status } = useSession();
  return (
    <AgoraGate>
      <Page>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('form.title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('form.intro')}</p>
        </div>
        {status === 'signedIn' ? <DebateForm group={null} /> : <SignInFirst />}
      </Page>
    </AgoraGate>
  );
}

function GroupItem({ g }: { g: Group }) {
  const t = useTranslations('agora.groups');
  return (
    <article
      aria-labelledby={`grupo-${g.id}`}
      className="flex h-full flex-col gap-2 rounded-xl bg-card p-6 shadow-sm"
    >
      <h2 id={`grupo-${g.id}`} className="font-heading text-h5 text-fg">
        <Link to="/grupos/$slug" params={{ slug: g.slug }} className="hover:underline">
          {g.name}
        </Link>
      </h2>
      <p className="line-clamp-3 text-body-sm text-fg-muted">{g.description}</p>
      <p className="mt-auto flex flex-wrap gap-x-4 text-caption text-fg-muted">
        <span>{t('members', { count: g.memberCount })}</span>
        <span>{t('debates', { count: g.debateCount })}</span>
        {g.me?.member && <span className="font-semibold text-positive">{t('youAreIn')}</span>}
      </p>
    </article>
  );
}

/** Rota /grupos (2.8c): grupos de qualquer tema; criar fica para membros (a API decide). */
export function GroupsPage() {
  const t = useTranslations('agora');
  const ts = useTranslations('states');
  const api = useApi();
  const { status } = useSession();
  const list = useQuery({
    queryKey: [...KEY, 'groups', status],
    queryFn: () => api.groups.list({ limit: 50 }),
  });

  return (
    <AgoraGate>
      <Page>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('groups.title')}</h1>
          <p className="text-body-sm text-fg-muted">{t('groups.intro')}</p>
        </div>
        <div>
          <Link to="/grupos/novo" className={buttonVariants({ className: 'gap-2' })}>
            <Users aria-hidden className="size-4" />
            {t('createGroup')}
          </Link>
        </div>
        {list.isPending ? (
          <LoadingState label={ts('loading')} />
        ) : list.isError ? (
          <LoadError error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.data.length === 0 ? (
          <EmptyState message={t('groups.empty')} />
        ) : (
          <ul className="grid gap-4 xl:grid-cols-2">
            {list.data.data.map((g) => (
              <li key={g.id}>
                <GroupItem g={g} />
              </li>
            ))}
          </ul>
        )}
      </Page>
    </AgoraGate>
  );
}

/** O grupo carregado: entrar e sair, denunciar, abrir debate nele e os seus debates. */
function GroupView({ group }: { group: Group }) {
  const t = useTranslations('agora');
  const tComments = useTranslations('comments');
  const ts = useTranslations('states');
  const locale = useLocale();
  const api = useApi();
  const client = useQueryClient();
  const author = useAuthorName();
  const { status } = useSession();
  const [g, setG] = useState(group);
  const [writing, setWriting] = useState(false);
  const [reported, setReported] = useState(false);
  const member = g.me?.member ?? false;
  const membership = useMutation({
    mutationFn: () => (member ? api.me.groups.leave(g.id) : api.me.groups.join(g.id)),
    onSuccess: (next) => {
      setG(next);
      if (!next.me?.member) setWriting(false);
      void client.invalidateQueries({ queryKey: [...KEY, 'groups'] });
    },
  });
  const debates = useQuery({
    queryKey: [...KEY, 'debates', 'group', g.slug, status],
    queryFn: () => api.debates.list({ group: g.slug, sort: 'active', limit: 50 }),
  });

  return (
    <Page>
      <div className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">{g.name}</h1>
        <p className="text-body whitespace-pre-line text-fg">{g.description}</p>
        <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
          <span>{t('groups.members', { count: g.memberCount })}</span>
          <span>{t('groups.debates', { count: g.debateCount })}</span>
          <span>
            {t('groups.createdBy', { name: author(g.creator) })}{' '}
            {t('groups.createdOn', { date: formatDate(g.createdAt, locale) ?? '' })}
          </span>
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm">
        {g.me === null ? (
          <SignInFirst />
        ) : (
          <>
            {member && (
              <p className="text-body-sm font-semibold text-positive">
                {g.me.role === 'owner' ? t('groups.owner') : t('groups.joined')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {member && !writing && (
                <Button type="button" className="gap-2" onClick={() => setWriting(true)}>
                  <MessageSquarePlus aria-hidden className="size-4" />
                  {t('groups.openDebateHere')}
                </Button>
              )}
              <Button
                type="button"
                variant={member ? 'ghost' : 'primary'}
                loading={membership.isPending}
                onClick={() => membership.mutate()}
              >
                {member ? t('groups.leave') : t('groups.join')}
              </Button>
            </div>
            {membership.isError && (
              <FormMessage tone="error">{t('errors.unavailable')}</FormMessage>
            )}
            {g.me.role !== 'owner' && !reported && (
              <details>
                <summary className={`${textAction} cursor-pointer`}>{t('groups.report')}</summary>
                <ReportForm
                  target={{ groupId: g.id }}
                  title={t('groups.reportTitle')}
                  onDone={() => setReported(true)}
                />
              </details>
            )}
            {reported && <FormMessage tone="success">{tComments('reported')}</FormMessage>}
          </>
        )}
      </div>

      {writing && (
        <section aria-labelledby="novo-debate" className="flex flex-col gap-3">
          <h2 id="novo-debate" className="font-heading text-h4 text-fg">
            {t('form.title')}
          </h2>
          <DebateForm group={{ id: g.id, name: g.name }} />
        </section>
      )}

      <section aria-labelledby="debates-grupo" className="flex flex-col gap-3">
        <h2 id="debates-grupo" className="font-heading text-h4 text-fg">
          {t('groups.groupDebates')}
        </h2>
        {debates.isPending ? (
          <LoadingState label={ts('loading')} />
        ) : debates.isError ? (
          <LoadError error={debates.error} onRetry={() => void debates.refetch()} />
        ) : debates.data.data.length === 0 ? (
          <EmptyState message={t('debates.emptyGroup')} />
        ) : (
          <ul className="flex flex-col gap-4">
            {debates.data.data.map((d) => (
              <li key={d.id}>
                <DebateItem d={d} showGroup={false} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Page>
  );
}

/** Rota /grupos/$slug (2.8c). O slug é validado antes de qualquer pedido. */
export function GroupPage() {
  const t = useTranslations();
  const { slug } = useParams({ from: '/grupos/$slug' });
  const valid = slugSchema.safeParse(slug);
  const api = useApi();
  const { status } = useSession();
  const query = useQuery({
    queryKey: [...KEY, 'group', slug, status],
    queryFn: () => api.groups.get(valid.data ?? ''),
    enabled: valid.success,
  });
  const notFound =
    !valid.success || (query.error instanceof ApiClientError && query.error.status === 404);

  return (
    <AgoraGate>
      {notFound ? (
        <EmptyState message={t('agora.groups.notFound')} className="m-8" />
      ) : query.isPending ? (
        <LoadingState label={t('states.loading')} className="m-8" />
      ) : query.isError ? (
        <div className="m-8">
          <LoadError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <GroupView key={query.dataUpdatedAt} group={query.data} />
      )}
    </AgoraGate>
  );
}

/** Rota /grupos/novo (2.8c): qualquer membro cria um grupo, sobre qualquer tema. */
export function NewGroupPage() {
  const t = useTranslations('agora');
  const api = useApi();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { status } = useSession();
  const [fields, setFields] = useState<{ name?: string; description?: string }>({});
  const create = useMutation({
    mutationFn: (input: { name: string; description: string }) => api.me.groups.create(input),
    onSuccess: async (g) => {
      await client.invalidateQueries({ queryKey: KEY });
      await navigate({ to: '/grupos/$slug', params: { slug: g.slug } });
    },
  });
  const error = create.isError ? errorKey(create.error) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = groupCreateSchema.safeParse({
      name: String(data.get('name') ?? ''),
      description: String(data.get('description') ?? ''),
    });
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
    create.mutate(parsed.data);
  }

  return (
    <AgoraGate>
      <Page>
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h3 text-fg">{t('form.createGroupTitle')}</h1>
          <p className="text-body-sm text-fg-muted">{t('form.createGroupIntro')}</p>
        </div>
        {status !== 'signedIn' ? (
          <SignInFirst />
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            {error && (
              <FormMessage tone="error">
                {t(`errors.${error === 'forbidden' ? 'membersOnly' : error}`)}
              </FormMessage>
            )}
            <TextField
              name="name"
              label={t('form.groupName')}
              hint={t('form.groupNameHint', { max: GROUP_NAME_MAX })}
              maxLength={GROUP_NAME_MAX}
              error={fields.name}
              required
            />
            <TextAreaField
              name="description"
              label={t('form.description')}
              hint={t('form.descriptionHint', { max: GROUP_DESCRIPTION_MAX })}
              rows={5}
              maxLength={GROUP_DESCRIPTION_MAX}
              error={fields.description}
              required
            />
            <div>
              <Button type="submit" loading={create.isPending}>
                {create.isPending ? t('form.createPending') : t('form.createSubmit')}
              </Button>
            </div>
          </form>
        )}
      </Page>
    </AgoraGate>
  );
}
