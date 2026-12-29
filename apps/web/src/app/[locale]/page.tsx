import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  AboutTeaser,
  OrganizationsTeaser,
  PlatformHero,
  ToolsGrid,
} from '@/components/home/platform';
import { load, serverApi } from '@/lib/api';
import { config } from '@/lib/config';
import { getPublicFlags, isFlagOn } from '@/lib/flags';
import { jsonLd } from '@/lib/json-ld';

/** Página regenerada no máximo a cada 60 s (ISR): rápida e sempre atual. */
export const revalidate = 60;

/** Quantas organizações a página inicial mostra (a lista completa está em /organizacoes). */
const HOME_ORGANIZATIONS = 6;
/** A flag de cada bloco «Para todos». */
const TOOL_FLAGS = {
  agora: 'agora',
  consultations: 'consultations',
  data: 'observatory',
  territory: 'territory',
} as const;

/**
 * Página inicial da plataforma (ADR-019, 3B.5b): o que é a plataforma, as organizações por
 * ordem alfabética e o que é de todos. Sem o lema nem os princípios de nenhuma organização.
 */
export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const flags = await getPublicFlags();
  const organizations = isFlagOn(flags, 'organizations')
    ? await load(async () =>
        (await serverApi(locale).organizations.list()).data.slice(0, HOME_ORGANIZATIONS),
      )
    : null;

  const site = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: t('meta.siteName'),
    url: config.siteUrl,
    logo: `${config.siteUrl}/images/republica-symbol.svg`,
    slogan: t('meta.tagline'),
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON gerado por nós, sem dados do utilizador.
        dangerouslySetInnerHTML={{ __html: jsonLd(site) }}
      />
      <PlatformHero />
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 desktop:px-8">
        {organizations && <OrganizationsTeaser organizations={organizations} />}
        <ToolsGrid enabled={(key) => isFlagOn(flags, TOOL_FLAGS[key])} />
        <AboutTeaser />
      </div>
    </>
  );
}
