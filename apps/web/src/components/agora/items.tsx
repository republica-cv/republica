import { formatDate } from '@republica/localization/format';
import type { DebateSummary, Group } from '@republica/validation';
import { MessageSquare, ThumbsUp, Users } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { debatePath, groupPath } from '@/lib/agora/paths';

/** Nome de quem escreveu: conta eliminada ou sem nome de apresentação têm o seu texto. */
export async function authorName(author: { displayName: string | null } | null) {
  const t = await getTranslations('comments');
  return author ? (author.displayName ?? t('noName')) : t('deletedAuthor');
}

/** Debate numa lista: título, excerto, autor, grupo, última atividade e contagens. */
export async function DebateItem({
  debate: d,
  headingLevel = 3,
  showGroup = true,
}: {
  debate: DebateSummary;
  headingLevel?: 2 | 3;
  showGroup?: boolean;
}) {
  const t = await getTranslations('agora.debates');
  const locale = await getLocale();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="flex flex-col gap-2">
      <Heading className="font-heading text-h6 text-fg">
        <Link href={debatePath(d.slug)} className="hover:underline">
          {d.title}
        </Link>
      </Heading>
      <p className="line-clamp-2 text-body-sm text-fg-muted">{d.excerpt}</p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
        <span>{t('by', { name: await authorName(d.author) })}</span>
        {showGroup && d.group && (
          <Link
            href={groupPath(d.group.slug)}
            className="inline-flex min-h-6 items-center gap-1 font-semibold text-link hover:underline"
          >
            <Users aria-hidden className="size-3.5" />
            {t('inGroup', { name: d.group.name })}
          </Link>
        )}
        <time dateTime={d.lastActivityAt}>
          {t('lastActivity', { date: formatDate(d.lastActivityAt, locale) ?? '' })}
        </time>
        <span className="inline-flex items-center gap-1">
          <MessageSquare aria-hidden className="size-3.5" />
          {t('comments', { count: d.commentCount })}
        </span>
        <span className="inline-flex items-center gap-1">
          <ThumbsUp aria-hidden className="size-3.5" />
          {t('supports', { count: d.supportCount })}
        </span>
      </p>
    </article>
  );
}

/** Grupo numa lista: nome, descrição, membros e debates. */
export async function GroupItem({
  group: g,
  headingLevel = 3,
}: {
  group: Group;
  headingLevel?: 2 | 3;
}) {
  const t = await getTranslations('agora.groups');
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="flex h-full flex-col gap-2 rounded-lg border border-line bg-card p-4">
      <Heading className="font-heading text-h6 text-fg">
        <Link href={groupPath(g.slug)} className="hover:underline">
          {g.name}
        </Link>
      </Heading>
      <p className="line-clamp-3 text-body-sm text-fg-muted">{g.description}</p>
      <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
        <span className="inline-flex items-center gap-1">
          <Users aria-hidden className="size-3.5" />
          {t('members', { count: g.memberCount })}
        </span>
        <span>{t('debates', { count: g.debateCount })}</span>
        {g.me?.member && <span className="font-semibold text-positive">{t('youAreIn')}</span>}
      </p>
    </article>
  );
}
