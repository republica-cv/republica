import { Button, Card, EmptyState, ErrorState } from '@republica/ui';
import type { Organization } from '@republica/validation';
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  MapPin,
  MessagesSquare,
  type LucideIcon,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { OrganizationCard } from '@/components/organizations/card';
import { Link } from '@/i18n/navigation';
import type { Loaded } from '@/lib/api';
import { ORGANIZATIONS_PATH } from '@/lib/organizations/paths';
import { HeroBackdrop } from './hero-backdrop';
import { SectionCard } from './section-card';

/**
 * Página inicial da plataforma (ADR-019, 3B.5b): o que é de todos, sem o lema nem os
 * princípios de nenhuma organização.
 */
export async function PlatformHero() {
  const t = await getTranslations('platformHome.hero');
  return (
    <section aria-labelledby="hero-titulo" className="relative isolate overflow-hidden bg-sidebar">
      <HeroBackdrop className="absolute inset-0 -z-10 size-full" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0B1B33]/85 via-[#0B1B33]/45 to-transparent"
      />
      <div className="mx-auto max-w-7xl px-4 py-16 desktop:px-8 desktop:py-24">
        <div className="max-w-xl">
          <h1
            id="hero-titulo"
            className="font-editorial text-[clamp(2.5rem,6vw,4rem)] leading-[1.05] font-semibold text-white"
          >
            {t('title')}
          </h1>
          <p className="mt-4 text-body-lg text-white/90">{t('subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={ORGANIZATIONS_PATH}>
                {t('primaryCta')}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="text-white">
              <Link href="/agora">{t('secondaryCta')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Algumas organizações, por ordem alfabética (nenhuma em destaque), e a lista completa. */
export async function OrganizationsTeaser({
  organizations,
}: {
  organizations: Loaded<Organization[]>;
}) {
  const t = await getTranslations();
  return (
    <SectionCard
      id="organizacoes-titulo"
      title={t('platformHome.organizations.title')}
      seeAll={{ href: ORGANIZATIONS_PATH, label: t('platformHome.organizations.seeAll') }}
    >
      <p className="mb-4 text-body-sm text-fg-muted">{t('platformHome.organizations.intro')}</p>
      {!organizations.ok ? (
        <ErrorState message={t('organizations.error')} />
      ) : organizations.data.length === 0 ? (
        <EmptyState message={t('organizations.empty')} />
      ) : (
        <ul
          aria-label={t('platformHome.organizations.title')}
          className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3"
        >
          {organizations.data.map((org) => (
            <OrganizationCard key={org.slug} org={org} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

interface Tool {
  key: 'agora' | 'consultations' | 'data' | 'territory';
  href: string;
  icon: LucideIcon;
}

/** O que é de todos: só as secções ligadas (cada uma tem a sua flag). */
export async function ToolsGrid({ enabled }: { enabled: (key: Tool['key']) => boolean }) {
  const t = await getTranslations('platformHome.tools');
  const tools: Tool[] = [
    { key: 'agora', href: '/agora', icon: MessagesSquare },
    { key: 'consultations', href: '/agora/consultas', icon: ClipboardList },
    { key: 'data', href: '/dados', icon: BarChart3 },
    { key: 'territory', href: '/territorio', icon: MapPin },
  ];
  const shown = tools.filter((tool) => enabled(tool.key));
  if (shown.length === 0) return null;
  return (
    <section aria-labelledby="ferramentas-titulo" className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 id="ferramentas-titulo" className="font-heading text-h4 text-fg">
          {t('title')}
        </h2>
        <p className="text-body-sm text-fg-muted">{t('intro')}</p>
      </header>
      <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-4">
        {shown.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <Card className="flex h-full flex-col gap-2 p-5">
              <Icon aria-hidden className="size-6 text-fg-muted" />
              <h3 className="font-heading text-h6">
                <Link href={href} className="text-link hover:underline">
                  {t(`${key}.title`)}
                </Link>
              </h3>
              <p className="text-body-sm text-fg-muted">{t(`${key}.body`)}</p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A neutralidade em duas linhas, com a ligação para «Sobre a plataforma». */
export async function AboutTeaser() {
  const t = await getTranslations('platformHome.about');
  return (
    <section
      aria-labelledby="neutra-titulo"
      className="flex flex-col items-start gap-3 rounded-xl bg-sidebar p-6 text-sidebar-fg"
    >
      <h2 id="neutra-titulo" className="font-editorial text-h3 leading-tight">
        {t('title')}
      </h2>
      <p className="max-w-2xl text-body">{t('body')}</p>
      <Button asChild variant="secondary" className="text-sidebar-fg">
        <Link href="/sobre">
          {t('cta')}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}
