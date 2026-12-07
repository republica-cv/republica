import { ApiClientError } from '@republica/api-client';
import { ErrorState } from '@republica/ui';
import { consultationOutcomeFrom, idSchema, type Consultation } from '@republica/validation';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { cache } from 'react';
import { ConsultationView } from '@/components/consultation';
import { Page } from '@/components/shell';
import { authedApi, getFlags } from '@/lib/auth/server';
import { consultationsPath } from '@/lib/consultations/paths';

/** A consulta (uma vez por pedido); null se não existe ou é rascunho. */
const loadConsultation = cache(async (id: string): Promise<Consultation | null | 'error'> => {
  if (!idSchema.safeParse(id).success) return null;
  try {
    return await (await authedApi()).consultations.get(id);
  } catch (e) {
    return e instanceof ApiClientError && e.status === 404 ? null : 'error';
  }
});

export async function generateMetadata({
  params,
}: PageProps<'/consultas/[id]'>): Promise<Metadata> {
  const t = await getTranslations('consultations');
  const c = await loadConsultation((await params).id);
  return { title: c && c !== 'error' ? c.title : t('title') };
}

/** Uma consulta: questionário (sem JavaScript), avisos ou resultados. Só com a flag. */
export default async function ConsultationPage({
  params,
  searchParams,
}: PageProps<'/consultas/[id]'>) {
  if ((await getFlags()).consultations !== true) notFound();
  const c = await loadConsultation((await params).id);
  if (!c) notFound();
  const t = await getTranslations('consultations');
  const locale = await getLocale();

  return (
    <Page>
      <p>
        <Link
          href={consultationsPath({})}
          className="text-body-sm text-link underline underline-offset-2"
        >
          {t('title')}
        </Link>
      </p>
      {c === 'error' ? (
        <>
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <ErrorState message={t('error')} />
        </>
      ) : (
        <ConsultationView
          c={c}
          locale={locale}
          outcome={consultationOutcomeFrom(await searchParams)}
        />
      )}
    </Page>
  );
}
