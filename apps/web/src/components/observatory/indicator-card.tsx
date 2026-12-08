import { Card } from '@republica/ui';
import type { IndicatorSummary } from '@republica/validation';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import {
  change,
  indicatorPath,
  periodLabel,
  valueLabel,
  type ObservatoryText,
} from '@/lib/observatory/present';

export async function observatoryText(): Promise<ObservatoryText> {
  const t = await getTranslations('observatory');
  return {
    quarter: (style, quarter, year) => t(`quarter.${style}`, { quarter, year }),
    pp: t('pp'),
  };
}

const ICON = { up: ArrowUpRight, down: ArrowDownRight, same: ArrowRight } as const;

/** Variação face ao período anterior, em texto neutro (a cor não julga). */
export async function Change({ i, locale }: { i: IndicatorSummary; locale: string }) {
  const t = await getTranslations('observatory');
  const c = change(i, locale, await observatoryText());
  if (!c) return null;
  const Icon = ICON[c.direction];
  return (
    <p className="inline-flex items-center gap-1 text-body-sm text-fg-muted">
      <Icon aria-hidden className="size-4 shrink-0" />
      {t('change', { direction: c.direction, amount: c.amount, period: c.period })}
    </p>
  );
}

/** Um indicador na lista (dentro da secção do tema): valor mais recente, variação e fonte. */
export async function IndicatorCard({ i, locale }: { i: IndicatorSummary; locale: string }) {
  const t = await getTranslations('observatory');
  const text = await observatoryText();
  const titleId = `indicador-${i.id}`;
  return (
    <article aria-labelledby={titleId}>
      <Card className="flex h-full flex-col gap-3 p-5">
        <h3 id={titleId} className="font-heading text-h6 text-fg">
          <Link href={indicatorPath(i.slug)} className="hover:underline">
            {i.title}
          </Link>
        </h3>
        {i.latest && (
          <div className="flex flex-col gap-1">
            <p className="font-heading text-h3 font-semibold text-fg">
              {valueLabel(i, i.latest.value, locale)}
            </p>
            <p className="text-caption text-fg-muted">
              {t('latest', { period: periodLabel(i, i.latest.period, locale, text) })}
            </p>
          </div>
        )}
        <Change i={i} locale={locale} />
        <p className="mt-auto text-caption text-fg-muted">
          {t('source')}: {i.source.name}
        </p>
      </Card>
    </article>
  );
}
