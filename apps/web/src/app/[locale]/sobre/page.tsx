import { Button } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader, PageShell } from '@/components/content/page-header';
import { Link } from '@/i18n/navigation';
import { ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { pageAlternates } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/sobre'>): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'about' });
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates('/sobre', locale),
  };
}

const SECTIONS = ['what', 'organizations', 'privacy', 'shared'] as const;

/**
 * «Sobre a plataforma» (ADR-019, 3B.5b): o que a plataforma é e as regras iguais para
 * todas as organizações (verificação, nenhum destaque, os dados de cada uma).
 */
export default async function AboutPage({ params }: PageProps<'/[locale]/sobre'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  return (
    <PageShell>
      <PageHeader title={t('title')} intro={t('intro')} crumbs={[{ label: t('title') }]} />
      {SECTIONS.map((key) => (
        <section
          key={key}
          aria-labelledby={`sobre-${key}`}
          className="flex max-w-3xl flex-col gap-2"
        >
          <h2 id={`sobre-${key}`} className="font-heading text-h4 text-fg">
            {t(`${key}.title`)}
          </h2>
          <p className="text-body text-fg">{t(`${key}.body`)}</p>
        </section>
      ))}
      <div>
        <Button asChild>
          <Link href={ORGANIZATIONS_PATH}>
            {t('seeOrganizations')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
    </PageShell>
  );
}
