import type { IndicatorStatus } from '@republica/validation';
import { cn } from '@republica/ui';
import { Archive, CircleCheck, PencilLine } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const STYLE = {
  draft: { icon: PencilLine, className: 'bg-fg/8 text-fg-muted' },
  published: { icon: CircleCheck, className: 'bg-positive/10 text-positive' },
  archived: { icon: Archive, className: 'bg-fg/8 text-fg-muted' },
} as const;

/** Estado de um indicador com ícone + texto (a cor nunca é a única pista, WCAG 1.4.1). */
export async function IndicatorStatusBadge({ status }: { status: IndicatorStatus }) {
  const t = await getTranslations('admin.observatory.status');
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
