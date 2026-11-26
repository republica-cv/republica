import { ApiClientError } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import { Button, FormMessage } from '@republica/ui';
import {
  COMMENT_MAX,
  REPORT_CATEGORIES,
  type Comment,
  type CreateComment,
  type ReportCategory,
} from '@republica/validation';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { openExternal } from '@/lib/external';
import { useFlag } from '@/lib/flags';
import { useSession } from '@/lib/session';

const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
export const textAction =
  'inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2';

/** Onde se comenta: uma proposta ou um debate da Ágora (2.8). */
export type CommentTarget = { proposalId: string } | { debateId: string };
/** O que se denuncia: um comentário, um debate ou um grupo (2.8). */
export type ReportTarget = { commentId: string } | { debateId: string } | { groupId: string };

function CommentForm({
  label,
  onSubmit,
  onCancel,
}: {
  label: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations('comments');
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get('body') ?? '').trim();
    if (!body) return setError(t('errors.empty'));
    if (body.length > COMMENT_MAX) return setError(t('errors.tooLong', { max: COMMENT_MAX }));
    setBusy(true);
    try {
      await onSubmit(body);
      form.reset();
      setError(null);
    } catch {
      setError(t('errors.unavailable'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2" noValidate>
      <label htmlFor={id} className="text-body-sm font-semibold text-fg">
        {label}
      </label>
      <textarea
        id={id}
        name="body"
        rows={3}
        maxLength={COMMENT_MAX}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erro` : undefined}
        className={fieldClass}
      />
      {error && (
        <p id={`${id}-erro`} className="text-caption font-semibold text-negative">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" loading={busy}>
          {busy ? t('publishing') : t('publish')}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Denunciar: motivo e nota opcional (quem denuncia nunca é mostrado). */
export function ReportForm({
  target,
  title,
  onDone,
}: {
  target: ReportTarget;
  /** Pergunta do topo (por defeito, a dos comentários). */
  title?: string;
  onDone: () => void;
}) {
  const t = useTranslations('comments');
  const api = useApi();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const report = useMutation({
    mutationFn: (input: { category: ReportCategory; note: string }) =>
      api.me.comments.report({
        ...target,
        category: input.category,
        ...(input.note && { note: input.note }),
      }),
    onSuccess: onDone,
    onError: (e) =>
      setError(
        e instanceof ApiClientError && e.details.some((d) => d.issue === 'own')
          ? t('errors.own')
          : t('errors.unavailable'),
      ),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const category = String(data.get('category') ?? '') as ReportCategory;
    if (!REPORT_CATEGORIES.includes(category)) return setError(t('errors.category'));
    report.mutate({ category, note: String(data.get('note') ?? '').trim() });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 py-2" noValidate>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-body-sm font-semibold text-fg">
          {title ?? t('reportTitle')}
        </legend>
        {REPORT_CATEGORIES.map((c) => (
          <label key={c} className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
            <input type="radio" name="category" value={c} className="size-5 accent-primary" />
            {t(`categories.${c}`)}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${id}-nota`} className="text-body-sm font-semibold text-fg">
        {t('reportNote')}
      </label>
      <textarea id={`${id}-nota`} name="note" rows={2} maxLength={500} className={fieldClass} />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <div>
        <Button type="submit" size="sm" variant="secondary" loading={report.isPending}>
          {t('reportSend')}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({
  comment,
  signedIn,
  onDelete,
  replyAction,
  children,
}: {
  comment: Comment;
  signedIn: boolean;
  onDelete: () => Promise<void>;
  replyAction?: ReactNode;
  children?: ReactNode;
}) {
  const t = useTranslations('comments');
  const locale = useLocale();
  const [reported, setReported] = useState(false);
  const headingId = `comentario-${comment.id}`;
  const name = comment.author ? (comment.author.displayName ?? t('noName')) : t('deletedAuthor');
  const visible = comment.status === 'visible';

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-2">
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h3 id={headingId} className="text-body-sm font-semibold text-fg">
          {name}
        </h3>
        <time dateTime={comment.createdAt} className="text-caption text-fg-muted">
          {formatDate(comment.createdAt, locale)}
        </time>
      </header>
      {visible ? (
        <p className="text-body whitespace-pre-line text-fg">{comment.body}</p>
      ) : (
        <p className="text-body-sm text-fg-muted italic">
          {comment.status === 'hidden' ? t('hidden') : t('deleted')}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-x-4">
        {replyAction}
        {comment.mine && comment.status !== 'deleted' && (
          <details>
            <summary className={`${textAction} cursor-pointer`}>{t('delete')}</summary>
            <div className="flex flex-col gap-2 py-2">
              <p className="text-body-sm text-fg">{t('deleteConfirm')}</p>
              <div>
                <Button type="button" size="sm" variant="secondary" onClick={() => void onDelete()}>
                  {t('deleteYes')}
                </Button>
              </div>
            </div>
          </details>
        )}
        {signedIn && !comment.mine && visible && !reported && (
          <details>
            <summary className={`${textAction} cursor-pointer`}>{t('report')}</summary>
            <ReportForm target={{ commentId: comment.id }} onDone={() => setReported(true)} />
          </details>
        )}
      </div>
      {reported && <FormMessage tone="success">{t('reported')}</FormMessage>}
      {children}
    </article>
  );
}

function Comments({ slug, target }: { slug: string; target: CommentTarget }) {
  const kind = 'debateId' in target ? 'debate' : 'proposal';
  const t = useTranslations('comments');
  const api = useApi();
  const client = useQueryClient();
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  // Com sessão, a API marca os comentários da própria pessoa: chave separada.
  const query = useInfiniteQuery({
    queryKey: ['comments', kind, slug, signedIn],
    queryFn: ({ pageParam }) => {
      const page = pageParam ? { cursor: pageParam } : {};
      return kind === 'debate'
        ? api.debates.comments(slug, page)
        : api.proposals.comments(slug, page);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['comments', kind, slug] });
  const create = async (input: CreateComment) => {
    await api.me.comments.create(input);
    await refresh();
  };
  const remove = async (id: string) => {
    await api.me.comments.remove(id);
    await refresh();
  };
  const threads = query.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <section aria-labelledby="sec-comentarios" className="flex flex-col gap-5">
      <h2 id="sec-comentarios" className="font-heading text-h5 text-fg">
        {t('title')}
      </h2>
      {signedIn ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-fg-muted">
            {t.rich('public', {
              rules: (chunks) => (
                <button
                  type="button"
                  className="text-link underline underline-offset-2"
                  onClick={() => void openExternal(`${config.webUrl}/termos`)}
                >
                  {chunks}
                </button>
              ),
            })}
          </p>
          <CommentForm label={t('write')} onSubmit={(body) => create({ ...target, body })} />
        </div>
      ) : (
        <p className="text-body-sm text-fg">
          {t.rich('signIn', {
            link: (chunks) => (
              <Link to="/entrar" className="font-semibold text-link underline underline-offset-2">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}

      {query.isError && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-body-sm text-fg">{t('error')}</p>
          <Button type="button" size="sm" variant="secondary" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}
      {query.isSuccess && threads.length === 0 && (
        <p className="text-body-sm text-fg-muted">{t('empty')}</p>
      )}

      {threads.length > 0 && (
        <ol className="flex flex-col gap-6">
          {threads.map((c) => (
            <li key={c.id} className="border-l-2 border-line pl-4">
              <CommentItem
                comment={c}
                signedIn={signedIn}
                onDelete={() => remove(c.id)}
                replyAction={
                  signedIn && c.status === 'visible' && replyingTo !== c.id ? (
                    <button
                      type="button"
                      className={textAction}
                      onClick={() => setReplyingTo(c.id)}
                    >
                      {t('reply')}
                    </button>
                  ) : undefined
                }
              >
                {c.replies.length > 0 && (
                  <ol className="mt-3 flex flex-col gap-4 border-l-2 border-line pl-4">
                    {c.replies.map((r) => (
                      <li key={r.id}>
                        <CommentItem
                          comment={r}
                          signedIn={signedIn}
                          onDelete={() => remove(r.id)}
                        />
                      </li>
                    ))}
                  </ol>
                )}
                {replyingTo === c.id && (
                  <div className="mt-3">
                    <CommentForm
                      label={t('replyTo', { name: c.author?.displayName ?? t('noName') })}
                      onCancel={() => setReplyingTo(null)}
                      onSubmit={async (body) => {
                        await create({ ...target, parentId: c.id, body });
                        setReplyingTo(null);
                      }}
                    />
                  </div>
                )}
              </CommentItem>
            </li>
          ))}
        </ol>
      )}

      {query.hasNextPage && (
        <div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t('more')}
          </Button>
        </div>
      )}
    </section>
  );
}

/**
 * Comentários de uma proposta (entrega 2.4, só com a flag `comments`) ou de um debate da
 * Ágora (2.8). Ler é público; comentar, responder, apagar os meus e denunciar exigem sessão.
 */
export function CommentsSection({ slug, ...target }: { slug: string } & CommentTarget) {
  const comments = useFlag('comments');
  if ('proposalId' in target && !comments) return null;
  return <Comments slug={slug} target={target} />;
}
