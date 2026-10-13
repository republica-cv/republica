import { Button } from '@republica/ui';
import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Image from 'next/image';
import { Link } from '@/i18n/navigation';
import { HeroBackdrop } from './hero-backdrop';

/** Hero (especificação §50, maqueta oficial): título editorial, 2 CTAs e citação em vidro. */
export async function Hero() {
  const t = await getTranslations('home.hero');
  return (
    <section aria-labelledby="hero-titulo" className="relative isolate overflow-hidden bg-sidebar">
      <HeroBackdrop className="absolute inset-0 -z-10 size-full" />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0B1B33]/85 via-[#0B1B33]/45 to-transparent"
      />
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-16 desktop:flex-row desktop:items-end desktop:justify-between desktop:px-8 desktop:py-24">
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
              <Link href="/visao">
                {t('primaryCta')}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary" className="text-white">
              <Link href="/participar">{t('secondaryCta')}</Link>
            </Button>
          </div>
        </div>
        <figure className="hidden max-w-sm rounded-xl border border-white/25 bg-white/10 p-6 text-white shadow-lg backdrop-blur-md desktop:block">
          <blockquote className="font-editorial text-h4 leading-snug">“{t('quote')}”</blockquote>
          <figcaption className="mt-4 flex items-center gap-3 text-body-sm">
            <Image src="/images/republica-symbol-inverse.svg" alt="" width={32} height={32} />
            <span>
              <span className="block font-semibold">{t('quoteAuthor')}</span>
              <span className="text-white/80">{t('quoteRole')}</span>
            </span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
