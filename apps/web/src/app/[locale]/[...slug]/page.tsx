import { Button, buttonVariants } from '@republica/ui';
import { Construction } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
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
  const t = await getTranslations('sections.comingSoon');
  // A Ágora ainda não abriu, mas as sondagens (2.6) e as consultas (2.7) já se respondem.
  const agora = slug.join('/') === 'agora';
  const flags = agora ? await getPublicFlags() : {};
  const polls = agora && isFlagOn(flags, 'polls');
  const consultations = agora && isFlagOn(flags, 'consultations');
  const tPolls = await getTranslations('polls');
  const tConsultations = await getTranslations('consultations');

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 px-4 py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-caution/10 text-caution">
        <Construction aria-hidden className="size-7" />
      </span>
      <p className="rounded-full bg-caution/10 px-3 py-1 text-caption text-caution">{t('badge')}</p>
      <h1 className="font-editorial text-h1 text-fg">{t('title', { section: label })}</h1>
      <p className="text-body text-fg-muted">{t('body')}</p>
      {(polls || consultations) && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-card p-5">
          <p className="text-body text-fg">{tPolls('agoraNote')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {polls && (
              <Link href="/agora/sondagens" className={buttonVariants({ variant: 'secondary' })}>
                {tPolls('agoraLink')}
              </Link>
            )}
            {consultations && (
              <Link href="/agora/consultas" className={buttonVariants({ variant: 'secondary' })}>
                {tConsultations('agoraLink')}
              </Link>
            )}
          </div>
        </div>
      )}
      <Button asChild>
        <Link href="/">{t('back')}</Link>
      </Button>
    </div>
  );
}
