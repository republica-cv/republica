import { ApiClientError } from '@republica/api-client';
import { shareUrl } from '@republica/deep-links';
import { APPLICATION_MESSAGE_MAX, slugSchema, type Opportunity } from '@republica/validation';
import { Card, ErrorState, FormMessage, SubmitButton } from '@republica/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache, type ReactNode } from 'react';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ShareButton } from '@/components/content/share-button';
import { ClientMessages } from '@/i18n/client-messages';
import { datesOf, placeOf } from '@/components/volunteering/items';
import { Link } from '@/i18n/navigation';
import { signInPath } from '@/lib/auth/paths';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates, searchParam } from '@/lib/seo';
import { applicationAction } from '@/lib/volunteering/actions';
import { opportunityPath, VOLUNTEER_PAGE } from '@/lib/volunteering/paths';

/** A oportunidade (uma vez por pedido); null se não existe ou é rascunho. */
const loadOpportunity = cache(
  async (locale: string, slug: string): Promise<Opportunity | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await (await authedApi(locale)).volunteering.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/participar/voluntario/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const o = await loadOpportunity(locale, slug);
  const t = await getTranslations({ locale, namespace: 'volunteering' });
  if (!o || o === 'error') return { title: t('title') };
  return {
    title: o.title,
    alternates: pageAlternates(opportunityPath(slug), locale, { translations: false }),
  };
}

const ERRORS = ['consent', 'closed', 'already_applied', 'unavailable'];

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-fg-muted">{label}</dt>
      <dd className="text-body-sm font-semibold text-fg">{children}</dd>
    </div>
  );
}

/**
 * Uma oportunidade de voluntariado (entrega 2.10b): detalhes e candidatura com
 * consentimento explícito (sem JavaScript). Sem cache (estado pessoal).
 */
export default async function OpportunityPage({
  params,
  searchParams,
}: PageProps<'/[locale]/participar/voluntario/[slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'volunteering')) notFound();
  const o = await loadOpportunity(locale, slug);
  if (!o) notFound();
  const t = await getTranslations('volunteering');
  const query = await searchParams;
  const crumbs = [{ label: t('title'), href: VOLUNTEER_PAGE }];

  if (o === 'error') {
    return (
      <PageShell>
        <PageHeader title={t('title')} crumbs={crumbs} />
        <ErrorState message={t('opportunities.error')} />
      </PageShell>
    );
  }

  const done = searchParam(query, 'candidatura');
  const error = searchParam(query, 'erro');
  const hidden = (op: 'apply' | 'withdraw') => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="opportunityId" value={o.id} />
      <input type="hidden" name="slug" value={o.slug} />
      <input type="hidden" name="op" value={op} />
    </>
  );

  let action: ReactNode;
  if (o.me === null) {
    action = (
      <p className="text-body-sm text-fg">
        {t.rich('apply.signIn', {
          link: (chunks) => (
            <Link
              href={signInPath(opportunityPath(o.slug))}
              className="font-semibold text-link underline underline-offset-2"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  } else if (o.me.status) {
    action = (
      <div className="flex flex-col items-start gap-3">
        <p className="text-body-sm font-semibold text-fg">
          {t('apply.status', { status: t(`applications.status.${o.me.status}`) })}
        </p>
        <form action={applicationAction}>
          {hidden('withdraw')}
          <SubmitButton
            variant="ghost"
            label={t('apply.withdraw')}
            pending={t('apply.withdrawing')}
          />
        </form>
      </div>
    );
  } else if (o.status === 'closed') {
    action = <p className="text-body-sm text-fg">{t('apply.closed')}</p>;
  } else {
    action = (
      <form action={applicationAction} className="flex flex-col gap-3" noValidate>
        {hidden('apply')}
        <label htmlFor="campo-message" className="text-body-sm font-semibold text-fg">
          {t('apply.message')}
        </label>
        <p id="campo-message-dica" className="text-caption text-fg-muted">
          {t('apply.messageHint')}
        </p>
        <textarea
          id="campo-message"
          name="message"
          rows={3}
          maxLength={APPLICATION_MESSAGE_MAX}
          aria-describedby="campo-message-dica"
          className="rounded-md border border-line bg-canvas px-3 py-2 text-body text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        />
        <label className="flex items-start gap-2 text-body-sm text-fg">
          <input
            type="checkbox"
            name="consent"
            required
            aria-invalid={error === 'consent' ? true : undefined}
            className="mt-1 size-5 shrink-0 accent-primary"
          />
          {t('apply.consent')}
        </label>
        <div>
          <SubmitButton label={t('apply.submit')} pending={t('apply.pending')} />
        </div>
      </form>
    );
  }
  const dates = await datesOf(o);

  return (
    <PageShell>
      <PageHeader title={o.title} crumbs={[...crumbs, { label: o.title }]}>
        <ClientMessages namespaces={['share']}>
          <ShareButton
            url={shareUrl(config.siteUrl, { kind: 'opportunity', slug: o.slug })}
            title={o.title}
          />
        </ClientMessages>
      </PageHeader>
      {done === 'ok' && <FormMessage tone="success">{t('apply.done')}</FormMessage>}
      {done === 'retirada' && <FormMessage tone="success">{t('apply.withdrawn')}</FormMessage>}
      {error && (
        <FormMessage tone="error">
          {t(`errors.${ERRORS.includes(error) ? error : 'unavailable'}`)}
        </FormMessage>
      )}

      <div className="grid gap-6 desktop:grid-cols-3">
        <div className="flex flex-col gap-6 desktop:col-span-2">
          <p className="whitespace-pre-line text-body text-fg">{o.description}</p>
          <Card className="p-5">
            <section aria-labelledby="sec-detalhes" className="flex flex-col gap-3">
              <h2 id="sec-detalhes" className="font-heading text-h5 text-fg">
                {t('facts.title')}
              </h2>
              <dl className="grid gap-3 sm:grid-cols-2">
                <Fact label={t('facts.areas')}>
                  {o.areas.map((a) => t(`areas.${a}`)).join(', ')}
                </Fact>
                <Fact label={t('facts.where')}>{await placeOf(o)}</Fact>
                {o.skills.length > 0 && (
                  <Fact label={t('facts.skills')}>{o.skills.join(', ')}</Fact>
                )}
                {o.availability.length > 0 && (
                  <Fact label={t('facts.availability')}>
                    {o.availability.map((a) => t(`availability.${a}`)).join(', ')}
                  </Fact>
                )}
                {o.spots !== null && (
                  <Fact label={t('facts.spots')}>
                    {t('opportunities.spots', { count: o.spots })}
                  </Fact>
                )}
                {dates && <Fact label={t('facts.when')}>{dates}</Fact>}
              </dl>
            </section>
          </Card>
        </div>
        <aside>
          <Card className="p-5">
            <section
              id="candidatura"
              aria-labelledby="sec-candidatura"
              className="flex flex-col gap-3"
            >
              <h2 id="sec-candidatura" className="font-heading text-h5 text-fg">
                {t('apply.title')}
              </h2>
              {action}
              <p className="text-caption text-fg-muted">{t('privacy')}</p>
            </section>
          </Card>
        </aside>
      </div>
    </PageShell>
  );
}
