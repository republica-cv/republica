import { ApiClientError } from '@republica/api-client';
import { ErrorState } from '@republica/ui';
import { consultationOutcomeFrom, idSchema, type Consultation } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { ConsultationView } from '@/components/consultations/consultation';
import { Breadcrumbs, PageShell } from '@/components/content/page-header';
import { authedApi } from '@/lib/auth/server';
import { config } from '@/lib/config';
import { consultationsPath } from '@/lib/consultations/present';
import { getFlags, isFlagOn } from '@/lib/flags';
import { organizationPath, ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates } from '@/lib/seo';

/** A consulta (uma vez por pedido); null se não existe ou é rascunho. */
const loadConsultation = cache(
  async (locale: string, id: string): Promise<Consultation | null | 'error'> => {
    if (!idSchema.safeParse(id).success) return null;
    try {
      return await (await authedApi(locale)).consultations.get(id);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/consultas/[id]'>): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'consultations' });
  const c = await loadConsultation(locale, id);
  const title = c && c !== 'error' ? c.title : t('title');
  return { title, alternates: pageAlternates(consultationsPath({ id }), locale) };
}

/** Uma consulta (entrega 2.7b): questionário ou resultados. Só com a flag `consultations`. */
export default async function ConsultationPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/consultas/[id]'>) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'consultations')) notFound();
  const c = await loadConsultation(locale, id);
  if (!c) notFound();
  const t = await getTranslations('consultations');
  const to = await getTranslations('organizations');
  // As de uma organização (3B.7c): o caminho passa pela página dela.
  const owner = c !== 'error' ? c.organization : null;
  const crumbs = owner
    ? [
        { label: to('title'), href: ORGANIZATIONS_PATH },
        { label: owner.name, href: organizationPath(owner.slug) },
        { label: t('title'), href: consultationsPath({ organization: owner.slug }) },
      ]
    : [{ label: t('title'), href: consultationsPath({}) }];

  return (
    <PageShell>
      <Breadcrumbs items={[...crumbs, { label: c === 'error' ? t('title') : c.title }]} />
      {c === 'error' ? (
        <>
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <ErrorState message={t('error')} />
        </>
      ) : (
        <>
          <ConsultationView
            c={c}
            locale={locale}
            outcome={consultationOutcomeFrom(await searchParams)}
          />
          {/* Espaço cívico (2.12): a mesma consulta, só para a participação (é o da
              plataforma: só as consultas dela). */}
          {config.civicUrl && !owner && (
            <p className="text-body-sm">
              <a
                href={`${config.civicUrl}/consultas/${c.id}`}
                className="text-link underline underline-offset-2"
              >
                {t('civic.open')}
              </a>
            </p>
          )}
        </>
      )}
    </PageShell>
  );
}
