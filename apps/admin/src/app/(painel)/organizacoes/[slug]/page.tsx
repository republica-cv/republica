import { ApiClientError } from '@republica/api-client';
import { formatDate } from '@republica/localization/format';
import { Button, buttonVariants, Card, ErrorState, FormMessage } from '@republica/ui';
import {
  DECISIONS_NEEDING_REASON,
  ORGANIZATION_DECISIONS,
  type AdminOrganization,
  type OrganizationDecisionAction,
} from '@republica/validation';
import { ArrowLeft, FileText } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { decideOrganizationAction } from '@/lib/organizations/actions';

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Que decisões fazem sentido em cada estado (a API volta a verificar). */
const AVAILABLE: Record<AdminOrganization['status'], readonly OrganizationDecisionAction[]> = {
  requested: ['verify', 'reject'],
  verified: ['suspend', 'archive'],
  suspended: ['reactivate', 'archive'],
  rejected: ['archive'],
  archived: [],
};

async function load(slug: string) {
  try {
    return await (await authedApi()).admin.organizations.get(slug);
  } catch (e) {
    if (e instanceof ApiClientError && e.code === 'NOT_FOUND') notFound();
    return null;
  }
}

export async function generateMetadata({
  params,
}: PageProps<'/organizacoes/[slug]'>): Promise<Metadata> {
  const org = await load((await params).slug);
  return { title: org?.name ?? (await getTranslations('admin.organizations'))('title') };
}

/** Uma decisão: as positivas num botão; as negativas pedem o motivo (a organização vê-o). */
async function Decision({ slug, action }: { slug: string; action: OrganizationDecisionAction }) {
  const t = await getTranslations('admin.organizations.decisions');
  if (!DECISIONS_NEEDING_REASON.includes(action)) {
    return (
      <form action={decideOrganizationAction}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="action" value={action} />
        <Button type="submit">{t(action)}</Button>
      </form>
    );
  }
  const id = `motivo-${action}`;
  return (
    <details className="rounded-md border border-line px-3">
      <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold text-fg">
        {t(action)}
      </summary>
      <form action={decideOrganizationAction} className="flex flex-col gap-3 pb-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="action" value={action} />
        <label htmlFor={id} className="text-body-sm font-semibold text-fg">
          {t(`reasons.${action}`)}
        </label>
        <textarea
          id={id}
          name="reason"
          required
          maxLength={500}
          rows={3}
          className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
        <div>
          <Button type="submit" size="sm" variant="secondary">
            {t(`confirm.${action}`)}
          </Button>
        </div>
      </form>
    </details>
  );
}

/**
 * Rever uma organização (3B.4b): os dados públicos, a referência do registo, o
 * comprovativo e as decisões possíveis no estado atual. Nunca pessoas (ADR-019).
 */
export default async function OrganizationPage({
  params,
  searchParams,
}: PageProps<'/organizacoes/[slug]'>) {
  const { slug } = await params;
  const t = await getTranslations();
  const me = await getMe();
  if (!me || !canSee(me.permissions, 'organizations')) {
    return <ErrorState message={t('admin.organizations.errors.forbidden')} />;
  }
  const org = await load(slug);
  const query = await searchParams;
  const result = first(query.resultado);
  const error = first(query.erro);
  const none = t('admin.organizations.none');

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/organizacoes"
        className="inline-flex min-h-11 items-center gap-2 self-start text-body-sm font-semibold text-link"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t('admin.organizations.back')}
      </Link>
      {result && (ORGANIZATION_DECISIONS as readonly string[]).includes(result) && (
        <FormMessage tone="success">{t(`admin.organizations.done.${result}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">
          {t.has(`admin.organizations.errors.${error}`)
            ? t(`admin.organizations.errors.${error}`)
            : t('admin.organizations.errors.unavailable')}
        </FormMessage>
      )}
      {!org ? (
        <ErrorState message={t('admin.organizations.error')} />
      ) : (
        <>
          <header className="flex flex-col gap-1">
            <p className="text-caption text-fg-muted">
              {t(`console.kind.${org.kind}`)} · {t(`console.status.${org.status}`)}
              {org.isDemo && ` · ${t('admin.list.demo')}`}
            </p>
            <h1 className="font-editorial text-h2 text-fg">{org.name}</h1>
            <p className="flex flex-wrap gap-x-3 text-caption text-fg-muted">
              <span>
                {t('admin.organizations.requestedAt', {
                  date: formatDate(org.requestedAt, LOCALE) ?? '',
                })}
              </span>
              {org.verifiedAt && (
                <span>
                  {t('admin.organizations.verifiedAt', {
                    date: formatDate(org.verifiedAt, LOCALE) ?? '',
                  })}
                </span>
              )}
              {org.statusChangedAt && (
                <span>
                  {t('admin.organizations.changedAt', {
                    date: formatDate(org.statusChangedAt, LOCALE) ?? '',
                  })}
                </span>
              )}
            </p>
          </header>

          <Card className="p-5">
            <dl className="grid gap-x-6 gap-y-3 tablet:grid-cols-[max-content_1fr]">
              {(
                [
                  ['acronym', org.acronym],
                  ['description', org.description],
                  ['contactEmail', org.contactEmail],
                  ['website', org.website],
                  ['registrationRef', org.registrationRef],
                  ['plan', t(`console.plan.${org.plan}`)],
                  ...(org.statusReason ? [['reason', org.statusReason] as const] : []),
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-body-sm font-semibold text-fg">
                    {t(`admin.organizations.fields.${key}`)}
                  </dt>
                  <dd className="text-body-sm break-words text-fg-muted">{value ?? none}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <section aria-labelledby="comprovativo" className="flex flex-col gap-2">
            <h2 id="comprovativo" className="font-heading text-h5 text-fg">
              {t('admin.organizations.proof.title')}
            </h2>
            {org.hasProof ? (
              <>
                <p className="text-caption text-fg-muted">{t('admin.organizations.proof.hint')}</p>
                <a
                  href={`/organizacoes/${encodeURIComponent(org.slug)}/comprovativo`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: 'secondary', className: 'self-start' })}
                >
                  <FileText aria-hidden />
                  {t('admin.organizations.proof.open')}
                </a>
              </>
            ) : (
              <p className="text-body-sm text-fg-muted">{t('admin.organizations.proof.missing')}</p>
            )}
          </section>

          <section aria-labelledby="decisao" className="flex flex-col gap-3">
            <h2 id="decisao" className="font-heading text-h5 text-fg">
              {t('admin.organizations.decisions.title')}
            </h2>
            {org.slug === 'republica' ? (
              <p className="text-body-sm text-fg-muted">
                {t('admin.organizations.decisions.protected')}
              </p>
            ) : AVAILABLE[org.status].length === 0 ? (
              <p className="text-body-sm text-fg-muted">
                {t('admin.organizations.decisions.none')}
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {AVAILABLE[org.status].map((action) => (
                  <Decision key={action} slug={org.slug} action={action} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
