import { formatMoney } from '@republica/localization/format';
import type { ProposalSummary } from '@republica/validation';
import { ErrorState, StatusBadge } from '@republica/ui';
import { ApiClientError } from '@republica/api-client';
import { MapPin, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import { config } from '@/lib/config';

/** Setor traduzido (setores desconhecidos aparecem como "Outro"), como na web. */
export function useSectorLabel() {
  const t = useTranslations('proposals.sector');
  return (sector: string) => (t.has(sector) ? t(sector) : t('other'));
}

/** Fora de produção, os conteúdos são de demonstração e isso diz-se sempre (CLAUDE.md). */
export function DemoBanner() {
  const t = useTranslations('demo');
  if (config.isProduction) return null;
  return (
    <p className="border-l-4 border-caution bg-canvas-subtle px-4 py-2 text-caption text-fg">
      {t('banner')}
    </p>
  );
}

/** Erro de um pedido: sem rede diz-se isso mesmo (e não "erro"), com "Tentar novamente". */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations();
  const offline = error instanceof ApiClientError && error.code === 'NETWORK_ERROR';
  return (
    <ErrorState
      {...(offline && { icon: WifiOff })}
      message={offline ? t('mobile.offline') : t('states.error')}
      action={
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 rounded-md border border-line px-4 text-body-sm font-semibold text-fg"
        >
          {t('states.retry')}
        </button>
      }
    />
  );
}

/** Resumo de uma proposta: estado, setor, âmbito, custo e prazo. */
export function ProposalMeta({
  proposal: p,
  children,
}: {
  proposal: ProposalSummary;
  children?: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const sector = useSectorLabel();
  const cost = formatMoney(p.estimatedCost, p.currency, locale);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-muted">
      <StatusBadge status={p.status} label={t(`proposals.status.${p.status}`)} />
      <span className="font-semibold text-cat-1">{sector(p.sector)}</span>
      <span className="inline-flex items-center gap-1">
        <MapPin aria-hidden className="size-3.5" />
        {p.municipality?.name ?? t('home.proposals.national')}
      </span>
      {cost && <span>{t('home.proposals.cost', { cost })}</span>}
      {p.timelineMonths !== null && (
        <span>{t('home.proposals.deadline', { months: p.timelineMonths })}</span>
      )}
      <span>{t('endorsements.count', { count: p.supportCount })}</span>
      {children}
    </div>
  );
}
