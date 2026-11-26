import { Button, EmptyState } from '@republica/ui';
import { ArrowRight, BarChart3, CalendarDays, MessagesSquare } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { SectionCard } from './section-card';

/** Agenda: os eventos chegam na Fase 2. Estado vazio honesto, sem eventos inventados. */
export async function AgendaTeaser() {
  const t = await getTranslations('home.agenda');
  return (
    <SectionCard id="agenda-titulo" title={t('title')}>
      <EmptyState icon={CalendarDays} message={t('empty')} />
    </SectionCard>
  );
}

/** "Cabo Verde 2050": cartão da visão (maqueta oficial). */
export async function VisionTeaser() {
  const t = await getTranslations('home.vision');
  return (
    <section
      aria-labelledby="visao-titulo"
      className="flex flex-col justify-end gap-3 rounded-xl bg-gradient-to-br from-[#1261A0] via-[#1B7FA8] to-[#F3B43F] p-6 text-white shadow-md"
    >
      <h2 id="visao-titulo" className="font-editorial text-h3 leading-tight">
        {t('title')}
      </h2>
      <p className="font-editorial text-h5">{t('subtitle')}</p>
      <Button asChild className="self-start">
        <Link href="/visao">
          {t('cta')}
          <ArrowRight aria-hidden />
        </Link>
      </Button>
    </section>
  );
}

/**
 * Ágora e Observatório: secções das fases 2 e 3, anunciadas como "em breve" até abrirem
 * (a Ágora abre com a flag `agora`, 2.8).
 */
export async function ComingSoonTeasers({ agoraOpen = false }: { agoraOpen?: boolean }) {
  const t = await getTranslations('home');
  const items = [
    {
      id: 'agora-titulo',
      icon: MessagesSquare,
      title: t('agora.title'),
      body: t('agora.subtitle'),
      note: agoraOpen ? null : t('agora.soon'),
      href: '/agora',
      cta: t('agora.cta'),
    },
    {
      id: 'observatorio-titulo',
      icon: BarChart3,
      title: t('observatory.title'),
      body: t('observatory.subtitle'),
      note: t('observatory.soon'),
      href: '/dados',
      cta: t('observatory.cta'),
    },
  ];
  return (
    <>
      {items.map(({ id, icon: Icon, title, body, note, href, cta }) => (
        <section
          key={id}
          aria-labelledby={id}
          className="flex flex-col gap-3 rounded-xl bg-card p-6 shadow-sm"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-link/10 text-link">
            <Icon aria-hidden className="size-5" />
          </span>
          <h2 id={id} className="font-heading text-h5 text-fg">
            {title}
          </h2>
          <p className="text-body-sm text-fg-muted">{body}</p>
          {note && <p className="text-caption text-caution">{note}</p>}
          <Link
            href={href}
            className="mt-auto inline-flex min-h-11 items-center gap-1 text-body-sm font-semibold text-link hover:underline"
          >
            {cta}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </section>
      ))}
    </>
  );
}
