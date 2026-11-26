import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComingSoon } from '@/components/content/coming-soon';
import { COMING_SOON_SECTIONS } from '@/lib/navigation';

/**
 * Secções ainda em construção (navegação nunca dá 404 a meio).
 * Qualquer outro caminho dá a página 404 localizada.
 * Uma secção implementada ganha rota própria, que tem prioridade sobre esta.
 */
async function sectionLabel(slug: string[]) {
  const [first, ...rest] = slug;
  const key = rest.length === 0 && first ? COMING_SOON_SECTIONS[first] : undefined;
  if (!key) return null;
  const t = await getTranslations();
  return key === 'legal' ? t(`footer.${legalKey(first ?? '')}`) : t(`nav.${key}`);
}

function legalKey(slug: string) {
  return (
    (
      {
        privacidade: 'privacy',
        termos: 'terms',
        cookies: 'cookies',
        acessibilidade: 'accessibility',
      } as const
    )[slug as 'privacidade'] ?? 'legal'
  );
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/[...slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const label = await sectionLabel(slug);
  return label ? { title: label } : {};
}

export default async function ComingSoonPage({ params }: PageProps<'/[locale]/[...slug]'>) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const label = await sectionLabel(slug);
  if (!label) notFound();
  return <ComingSoon label={label} />;
}
