import type { FinanceStatus } from '@republica/validation';
import { cn } from '@republica/ui';
import { Ban, CircleCheck, Hourglass } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const STYLE = {
  pending: { icon: Hourglass, className: 'bg-caution/10 text-caution' },
  published: { icon: CircleCheck, className: 'bg-positive/10 text-positive' },
  voided: { icon: Ban, className: 'bg-negative/10 text-negative' },
} as const;

/** Estado de uma entrada com ícone + texto (a cor nunca é a única pista, WCAG 1.4.1). */
export async function FinanceStatusBadge({ status }: { status: FinanceStatus }) {
  const t = await getTranslations('admin.finance.status');
  const { icon: Icon, className } = STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption whitespace-nowrap',
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {t(status)}
    </span>
  );
}
