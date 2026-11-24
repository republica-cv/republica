'use client';

import { formatDate } from '@republica/localization/format';
import { Button, FormMessage } from '@republica/ui';
import {
  COMMENT_MAX,
  REPORT_CATEGORIES,
  type Comment,
  type CommentThread,
} from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, usePathname } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import {
  createCommentAction,
  deleteCommentAction,
  listCommentsAction,
  reportCommentAction,
} from '@/lib/comments/actions';

const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';
const linkButton =
  'inline-flex min-h-11 items-center text-body-sm font-semibold text-link underline underline-offset-2';

/** Escrever um comentário ou uma resposta (texto simples). */
function CommentForm({
  proposalId,
  parentId,
  label,
  onCreated,
  onCancel,
}: {
  proposalId: string;
  parentId?: string;
  label: string;
  onCreated: (comment: Comment) => void;
  onCancel?: () => void;
}) {
  const t = useTranslations('comments');
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = String(new FormData(form).get('body') ?? '').trim();
    if (!body) return setError('empty');
    if (body.length > COMMENT_MAX) return setError('tooLong');
    setSending(true);
    const result = await createCommentAction({ proposalId, ...(parentId && { parentId }), body });
    setSending(false);
    if (!result.ok) return setError(result.error);
    setError(null);
    form.reset();
    onCreated(result.data);
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2" noValidate>
      <label htmlFor={id} className="text-body-sm font-semibold text-fg">
        {label}
      </label>
      <textarea
        id={id}
        name="body"
        rows={parentId ? 3 : 4}
        maxLength={COMMENT_MAX}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erro` : undefined}
        className={fieldClass}
      />
      {error && (
        <p id={`${id}-erro`} className="text-caption font-semibold text-negative">
          {t(`errors.${error}`, { max: COMMENT_MAX })}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" loading={sending}>
          {sending ? t('publishing') : t('publish')}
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

/** Denunciar: motivo (categoria) e nota opcional. Quem denuncia nunca é mostrado. */
function ReportForm({ commentId, onDone }: { commentId: string; onDone: () => void }) {
  const t = useTranslations('comments');
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const category = String(data.get('category') ?? '');
    if (!category) return setError('category');
    setSending(true);
    const note = String(data.get('note') ?? '').trim();
    const result = await reportCommentAction({ commentId, category, ...(note && { note }) });
    setSending(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-body-sm font-semibold text-fg">{t('reportTitle')}</legend>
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
      {error && (
        <FormMessage tone="error">{t(`errors.${error}`, { max: COMMENT_MAX })}</FormMessage>
      )}
      <div>
        <Button type="submit" size="sm" variant="secondary" loading={sending}>
          {t('reportSend')}
        </Button>
      </div>
    </form>
  );
}

/** Um comentário: autor, data, texto (ou o aviso) e as ações que cabem. */
function CommentItem({
  comment,
  signedIn,
  onDeleted,
  children,
  replyAction,
}: {
  comment: Comment;
  signedIn: boolean;
  onDeleted: () => void;
  children?: ReactNode;
  replyAction?: ReactNode;
}) {
  const t = useTranslations('comments');
  const locale = useLocale();
  const [reported, setReported] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const headingId = `comentario-${comment.id}`;
  const name = comment.author ? (comment.author.displayName ?? t('noName')) : t('deletedAuthor');
  const visible = comment.status === 'visible';

  async function remove() {
    const result = await deleteCommentAction(comment.id);
    if (result.ok) onDeleted();
    else setDeleteError(true);
  }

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
            <summary className={`${linkButton} cursor-pointer`}>{t('delete')}</summary>
            <div className="flex flex-col gap-2 py-2">
              <p className="text-body-sm text-fg">{t('deleteConfirm')}</p>
              <div>
                <Button type="button" size="sm" variant="secondary" onClick={() => void remove()}>
                  {t('deleteYes')}
                </Button>
              </div>
              {deleteError && <FormMessage tone="error">{t('errors.unavailable')}</FormMessage>}
            </div>
          </details>
        )}
        {signedIn && !comment.mine && visible && !reported && (
          <details>
            <summary className={`${linkButton} cursor-pointer`}>{t('report')}</summary>
            <div className="py-2">
              <ReportForm commentId={comment.id} onDone={() => setReported(true)} />
            </div>
          </details>
        )}
      </div>
      {reported && <FormMessage tone="success">{t('reported')}</FormMessage>}
      {children}
    </article>
  );
}

/**
 * Comentários de uma proposta (entrega 2.4): públicos, com respostas de um nível. Sem
 * sessão, convida a entrar. A moderação é humana (painel).
 */
export function Comments({ slug, proposalId }: { slug: string; proposalId: string }) {
  const t = useTranslations('comments');
  const pathname = usePathname();
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);

  async function load(cursor?: string) {
    const page = await listCommentsAction(slug, cursor);
    if (!page.ok) return setStatus('error');
    setSignedIn(page.signedIn);
    setThreads((current) => (cursor ? [...current, ...page.data] : page.data));
    setNextCursor(page.nextCursor);
    setStatus('ready');
  }

  useEffect(() => {
    let active = true;
    void listCommentsAction(slug).then((page) => {
      if (!active) return;
      if (!page.ok) return setStatus('error');
      setSignedIn(page.signedIn);
      setThreads(page.data);
      setNextCursor(page.nextCursor);
      setStatus('ready');
    });
    return () => {
      active = false;
    };
  }, [slug]);

  const markDeleted = (id: string) =>
    setThreads((current) =>
      current.map((c) =>
        c.id === id
          ? { ...c, status: 'deleted', body: null }
          : {
              ...c,
              replies: c.replies.map((r) =>
                r.id === id ? { ...r, status: 'deleted' as const, body: null } : r,
              ),
            },
      ),
    );

  return (
    <section aria-labelledby="sec-comentarios" className="flex flex-col gap-5">
      <h2 id="sec-comentarios" className="font-heading text-h4 text-fg">
        {t('title')}
      </h2>

      {signedIn ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-fg-muted">
            {t.rich('public', {
              rules: (chunks) => (
                <Link href="/termos" className="text-link underline underline-offset-2">
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <CommentForm
            proposalId={proposalId}
            label={t('write')}
            onCreated={(c) => setThreads((current) => [...current, { ...c, replies: [] }])}
          />
        </div>
      ) : (
        status === 'ready' && (
          <p className="text-body-sm text-fg">
            {t.rich('signIn', {
              link: (chunks) => (
                <Link
                  href={signInPath(pathname)}
                  className="font-semibold text-link underline underline-offset-2"
                >
                  {chunks}
                </Link>
              ),
            })}
          </p>
        )
      )}

      {status === 'loading' && <p className="text-body-sm text-fg-muted">…</p>}
      {status === 'error' && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-body-sm text-fg">{t('error')}</p>
          <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
            {t('retry')}
          </Button>
        </div>
      )}
      {status === 'ready' && threads.length === 0 && (
        <p className="text-body-sm text-fg-muted">{t('empty')}</p>
      )}

      {threads.length > 0 && (
        <ol className="flex flex-col gap-6">
          {threads.map((c) => (
            <li key={c.id} className="border-l-2 border-line pl-4">
              <CommentItem
                comment={c}
                signedIn={signedIn}
                onDeleted={() => markDeleted(c.id)}
                replyAction={
                  signedIn && c.status === 'visible' && replyingTo !== c.id ? (
                    <button
                      type="button"
                      className={linkButton}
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
                          onDeleted={() => markDeleted(r.id)}
                        />
                      </li>
                    ))}
                  </ol>
                )}
                {replyingTo === c.id && (
                  <div className="mt-3">
                    <CommentForm
                      proposalId={proposalId}
                      parentId={c.id}
                      label={t('replyTo', {
                        name: c.author?.displayName ?? t('noName'),
                      })}
                      onCancel={() => setReplyingTo(null)}
                      onCreated={(r) => {
                        setReplyingTo(null);
                        setThreads((current) =>
                          current.map((x) =>
                            x.id === c.id ? { ...x, replies: [...x.replies, r] } : x,
                          ),
                        );
                      }}
                    />
                  </div>
                )}
              </CommentItem>
            </li>
          ))}
        </ol>
      )}

      {nextCursor && (
        <div>
          <Button type="button" size="sm" variant="secondary" onClick={() => void load(nextCursor)}>
            {t('more')}
          </Button>
        </div>
      )}
    </section>
  );
}
