import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { ConsultationList } from '@/components/consultations/consultation-list';
import { config } from '@/lib/config';
import { getFlags, isFlagOn } from '@/lib/flags';
import { pageAlternates } from '@/lib/seo';

const PATH = '/agora/consultas';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/agora/consultas'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'consultations' });
  return { title: t('title'), description: t('intro'), alternates: pageAlternates(PATH, locale) };
}

/**
 * Consultas da plataforma (entregas 2.7b e 3B.7): abertas ou fechadas, mais recentes
 * primeiro; as de cada organização estão na página dela. Com sessão, a página não fica em
 * cache. Só com a flag `consultations`.
 */
export default async function ConsultationsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/agora/consultas'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!isFlagOn(await getFlags(locale), 'consultations')) notFound();
  const t = await getTranslations('consultations');
  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]}>
        <p className="max-w-3xl text-body-sm text-fg-muted">{t('privacy')}</p>
        {config.civicUrl && (
          <p className="max-w-3xl text-body-sm text-fg">
            {t('civic.note')}{' '}
            <a
              href={`${config.civicUrl}/consultas`}
              className="text-link underline underline-offset-2"
            >
              {t('civic.open')}
            </a>
          </p>
        )}
      </PageHeader>
      <ConsultationList locale={locale} query={await searchParams} />
    </PageShell>
  );
}
