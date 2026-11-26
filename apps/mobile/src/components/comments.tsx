import { formatDate } from '@republica/localization/format';
import {
  COMMENT_MAX,
  REPORT_CATEGORIES,
  type Comment,
  type CreateComment,
  type ReportCategory,
} from '@republica/validation';
import { ApiClientError } from '@republica/api-client';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useLocale, useTranslations } from 'use-intl';
import { useApi } from '@/lib/api';
import { config } from '@/lib/config';
import { useFlag } from '@/lib/flags';
import { useSession } from '@/lib/session';
import { space, touchMin, useTheme } from '@/theme';
import { Button } from './button';
import { Field } from './field';
import { Body, Heading } from './text';

/** Onde se comenta: uma proposta ou um debate da Ágora (2.8). */
export type CommentTarget = { proposalId: string } | { debateId: string };
/** O que se denuncia: um comentário, um debate ou um grupo (2.8). */
export type ReportTarget = { commentId: string } | { debateId: string } | { groupId: string };

/** Ação em texto (Responder, Apagar, Denunciar), com área de toque mínima. */
export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={{ minHeight: touchMin, justifyContent: 'center' }}
    >
      <Body
        size="body-sm"
        strong
        style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
      >
        {label}
      </Body>
    </Pressable>
  );
}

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
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const text = body.trim();
    if (!text) return setError(t('errors.empty'));
    if (text.length > COMMENT_MAX) return setError(t('errors.tooLong', { max: COMMENT_MAX }));
    setBusy(true);
    try {
      await onSubmit(text);
      setBody('');
      setError(null);
    } catch {
      setError(t('errors.unavailable'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space[2] }}>
      <Field
        label={label}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={COMMENT_MAX}
        style={{ minHeight: 96, textAlignVertical: 'top', paddingTop: space[2] }}
        error={error ?? undefined}
      />
      <View style={{ flexDirection: 'row', gap: space[3], flexWrap: 'wrap' }}>
        <Button
          label={busy ? t('publishing') : t('publish')}
          disabled={busy}
          onPress={() => void submit()}
        />
        {onCancel && <Button label={t('cancel')} variant="secondary" onPress={onCancel} />}
      </View>
    </View>
  );
}

/** Denunciar: motivo e nota opcional (quem denuncia nunca é mostrado). */
export function ReportPanel({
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
  const { colors } = useTheme();
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const report = useMutation({
    mutationFn: () =>
      api.me.comments.report({
        ...target,
        category: category ?? 'spam',
        ...(note.trim() && { note: note.trim() }),
      }),
    onSuccess: onDone,
    onError: (e) =>
      setError(
        e instanceof ApiClientError && e.details.some((d) => d.issue === 'own')
          ? t('errors.own')
          : t('errors.unavailable'),
      ),
  });
  return (
    <View style={{ gap: space[2], paddingVertical: space[2] }}>
      <Body strong accessibilityRole="header">
        {title ?? t('reportTitle')}
      </Body>
      <View accessibilityRole="radiogroup" style={{ gap: space[1] }}>
        {REPORT_CATEGORIES.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ checked: category === c }}
            onPress={() => setCategory(c)}
            style={{
              minHeight: touchMin,
              flexDirection: 'row',
              alignItems: 'center',
              gap: space[2],
            }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: colors['accent-secondary'],
                backgroundColor: category === c ? colors['accent-secondary'] : 'transparent',
              }}
            />
            <Body>{t(`categories.${c}`)}</Body>
          </Pressable>
        ))}
      </View>
      <Field label={t('reportNote')} value={note} onChangeText={setNote} maxLength={500} />
      {error && (
        <Body size="caption" accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </Body>
      )}
      <Button
        label={t('reportSend')}
        variant="secondary"
        disabled={report.isPending}
        onPress={() => {
          if (!category) return setError(t('errors.category'));
          report.mutate();
        }}
      />
    </View>
  );
}

function CommentView({
  comment,
  signedIn,
  onReply,
  onDelete,
}: {
  comment: Comment;
  signedIn: boolean;
  onReply?: () => void;
  onDelete: () => Promise<void>;
}) {
  const t = useTranslations('comments');
  const locale = useLocale();
  const { colors } = useTheme();
  const [panel, setPanel] = useState<'none' | 'delete' | 'report'>('none');
  const [reported, setReported] = useState(false);
  const name = comment.author ? (comment.author.displayName ?? t('noName')) : t('deletedAuthor');
  const visible = comment.status === 'visible';

  return (
    <View style={{ gap: space[1] }}>
      <View
        style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap', alignItems: 'baseline' }}
      >
        <Body strong accessibilityRole="header">
          {name}
        </Body>
        <Body size="caption" muted>
          {formatDate(comment.createdAt, locale)}
        </Body>
      </View>
      {visible ? (
        <Body>{comment.body}</Body>
      ) : (
        <Body size="body-sm" muted style={{ fontStyle: 'italic' }}>
          {comment.status === 'hidden' ? t('hidden') : t('deleted')}
        </Body>
      )}
      <View style={{ flexDirection: 'row', gap: space[4], flexWrap: 'wrap' }}>
        {onReply && <TextAction label={t('reply')} onPress={onReply} />}
        {comment.mine && comment.status !== 'deleted' && (
          <TextAction
            label={t('delete')}
            onPress={() => setPanel(panel === 'delete' ? 'none' : 'delete')}
          />
        )}
        {signedIn && !comment.mine && visible && !reported && (
          <TextAction
            label={t('report')}
            onPress={() => setPanel(panel === 'report' ? 'none' : 'report')}
          />
        )}
      </View>
      {panel === 'delete' && (
        <View style={{ gap: space[2] }}>
          <Body size="body-sm">{t('deleteConfirm')}</Body>
          <Button
            label={t('deleteYes')}
            variant="secondary"
            onPress={() => void onDelete().then(() => setPanel('none'))}
          />
        </View>
      )}
      {panel === 'report' && (
        <ReportPanel
          target={{ commentId: comment.id }}
          onDone={() => {
            setReported(true);
            setPanel('none');
          }}
        />
      )}
      {reported && (
        <Body size="body-sm" accessibilityLiveRegion="polite" style={{ color: colors.success }}>
          {t('reported')}
        </Body>
      )}
    </View>
  );
}

function Comments({ slug, target }: { slug: string; target: CommentTarget }) {
  const kind = 'debateId' in target ? 'debate' : 'proposal';
  const t = useTranslations('comments');
  const api = useApi();
  const client = useQueryClient();
  const router = useRouter();
  const { colors } = useTheme();
  const { status } = useSession();
  const signedIn = status === 'signedIn';
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  // Com sessão, a API marca os comentários da própria pessoa: chave separada.
  const key = ['comments', kind, slug, signedIn];
  const query = useInfiniteQuery({
    queryKey: key,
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
    <View style={{ gap: space[4] }}>
      <Heading level="h5">{t('title')}</Heading>
      {signedIn ? (
        <View style={{ gap: space[2] }}>
          <Body size="caption" muted>
            {t.rich('public', {
              rules: (chunks) => (
                <Body
                  size="caption"
                  accessibilityRole="link"
                  onPress={() => config.webUrl && void Linking.openURL(`${config.webUrl}/termos`)}
                  style={{ textDecorationLine: 'underline' }}
                >
                  {chunks}
                </Body>
              ),
            })}
          </Body>
          <CommentForm label={t('write')} onSubmit={(body) => create({ ...target, body })} />
        </View>
      ) : (
        <Body size="body-sm">
          {t.rich('signIn', {
            link: (chunks) => (
              <Body
                size="body-sm"
                strong
                accessibilityRole="link"
                onPress={() => router.push('/perfil')}
                style={{ color: colors['accent-secondary'], textDecorationLine: 'underline' }}
              >
                {chunks}
              </Body>
            ),
          })}
        </Body>
      )}

      {query.isError && (
        <View style={{ gap: space[2] }} accessibilityRole="alert">
          <Body size="body-sm">{t('error')}</Body>
          <Button label={t('retry')} variant="secondary" onPress={() => void query.refetch()} />
        </View>
      )}
      {query.isSuccess && threads.length === 0 && (
        <Body size="body-sm" muted>
          {t('empty')}
        </Body>
      )}

      {threads.map((c) => (
        <View
          key={c.id}
          style={{
            gap: space[3],
            borderLeftWidth: 2,
            borderColor: colors.border,
            paddingLeft: space[3],
          }}
        >
          <CommentView
            comment={c}
            signedIn={signedIn}
            onDelete={() => remove(c.id)}
            {...(signedIn &&
              c.status === 'visible' &&
              replyingTo !== c.id && { onReply: () => setReplyingTo(c.id) })}
          />
          {c.replies.map((r) => (
            <View
              key={r.id}
              style={{ borderLeftWidth: 2, borderColor: colors.border, paddingLeft: space[3] }}
            >
              <CommentView comment={r} signedIn={signedIn} onDelete={() => remove(r.id)} />
            </View>
          ))}
          {replyingTo === c.id && (
            <CommentForm
              label={t('replyTo', { name: c.author?.displayName ?? t('noName') })}
              onCancel={() => setReplyingTo(null)}
              onSubmit={async (body) => {
                await create({ ...target, parentId: c.id, body });
                setReplyingTo(null);
              }}
            />
          )}
        </View>
      ))}

      {query.hasNextPage && (
        <Button
          label={t('more')}
          variant="secondary"
          disabled={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}
        />
      )}
    </View>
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
