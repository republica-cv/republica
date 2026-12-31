import type { DocumentSummary, PostSummary, ProposalSummary } from '@republica/validation';
import { StatusBadge } from '@republica/ui';
import { FileText, Lock, MapPin } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { formatDate, formatMoney } from '@republica/localization/format';
import { webPath } from '@republica/deep-links';

/**
 * Interno (3B.8d): só para os filiados, ou para os filiados e os simpatizantes da organização.
 * Os públicos não levam etiqueta.
 */
export async function InternalTag({
  item,
}: {
  item: { visibility: 'public' | 'internal'; audience: 'everyone' | 'supporters' | 'members' };
}) {
  if (item.visibility !== 'internal') return null;
  const t = await getTranslations('content.internal');
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-fg">
      <Lock aria-hidden className="size-3.5" />
      {t(item.audience === 'members' ? 'members' : 'supporters')}
    </span>
  );
}

/** Etiquetas partilhadas (setor e categoria têm fallback "Outro"). */
export async function contentLabels() {
  const t = await getTranslations();
  const locale = await getLocale();
  const sector = (s: string) =>
    t.has(`proposals.sector.${s}`) ? t(`proposals.sector.${s}`) : t('proposals.sector.other');
  return { t, locale, sector };
}

/** A página de uma notícia ou artigo, na página da organização dona (3B.8c). */
export const postPath = (post: Pick<PostSummary, 'type' | 'slug' | 'organization'>) =>
  webPath({
    kind: post.type === 'news' ? 'news' : 'article',
    slug: post.slug,
    organization: post.organization.slug,
  });

/** Proposta numa lista: título, estado, resumo, setor, concelho, custo e prazo. */
export async function ProposalItem({
  proposal: p,
  headingLevel = 3,
}: {
  proposal: ProposalSummary;
  headingLevel?: 2 | 3;
}) {
  const { t, locale, sector } = await contentLabels();
  const cost = formatMoney(p.estimatedCost, p.currency, locale);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Heading className="font-heading text-h6 text-fg">
          <Link
            href={webPath({ kind: 'proposal', slug: p.slug, organization: p.organization.slug })}
            className="hover:underline"
          >
            {p.title}
          </Link>
        </Heading>
        <StatusBadge status={p.status} label={t(`proposals.status.${p.status}`)} />
      </div>
      <p className="line-clamp-2 text-body-sm text-fg-muted">{p.summary}</p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
        <span className="font-semibold text-cat-1">{sector(p.sector)}</span>
        <span className="inline-flex items-center gap-1">
          <MapPin aria-hidden className="size-3.5" />
          {p.municipality?.name ?? t('home.proposals.national')}
        </span>
        {cost && <span>{t('home.proposals.cost', { cost })}</span>}
        {p.timelineMonths !== null && (
          <span>{t('home.proposals.deadline', { months: p.timelineMonths })}</span>
        )}
        <span>{t('endorsements.count', { count: p.supportCount })}</span>
      </p>
    </article>
  );
}

/** Notícia ou artigo numa lista: categoria, data, título e excerto. */
export async function PostItem({
  post,
  headingLevel = 3,
  showExcerpt = true,
}: {
  post: PostSummary;
  headingLevel?: 2 | 3;
  showExcerpt?: boolean;
}) {
  const { locale, sector } = await contentLabels();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="flex gap-3">
      <span aria-hidden className="mt-1 h-12 w-1 shrink-0 rounded-full bg-cat-1" />
      <div className="flex flex-col gap-1">
        <p className="text-caption text-fg-muted">
          <span className="font-semibold text-link">{sector(post.category)}</span>
          {post.visibility === 'internal' && (
            <>
              {' · '}
              <InternalTag item={post} />
            </>
          )}
          {post.publishedAt && (
            <>
              {' · '}
              <time dateTime={post.publishedAt}>{formatDate(post.publishedAt, locale)}</time>
            </>
          )}
        </p>
        <Heading className="text-body-sm font-semibold text-fg">
          <Link href={postPath(post)} className="hover:underline">
            {post.title}
          </Link>
        </Heading>
        {showExcerpt && <p className="line-clamp-2 text-body-sm text-fg-muted">{post.excerpt}</p>}
      </div>
    </article>
  );
}

/** Documento numa lista: categoria, versão, data, título e descrição. */
export async function DocumentItem({ document: d }: { document: DocumentSummary }) {
  const { t, locale } = await contentLabels();
  return (
    <article className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-link/10 text-link">
        <FileText aria-hidden className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-caption text-fg-muted">
          <span className="font-semibold text-link">
            {t(`documentsPage.categories.${d.category}`)}
          </span>
          {d.visibility === 'internal' && (
            <>
              {' · '}
              <InternalTag item={d} />
            </>
          )}
          {' · '}
          {t('documentsPage.version', { version: d.currentVersion })}
          {d.publishedAt && (
            <>
              {' · '}
              <time dateTime={d.publishedAt}>{formatDate(d.publishedAt, locale)}</time>
            </>
          )}
        </p>
        <h2 className="font-heading text-h6 text-fg">
          <Link
            href={webPath({ kind: 'document', slug: d.slug, organization: d.organization.slug })}
            className="hover:underline"
          >
            {d.title}
          </Link>
        </h2>
        <p className="line-clamp-2 text-body-sm text-fg-muted">{d.description}</p>
      </div>
    </article>
  );
}
