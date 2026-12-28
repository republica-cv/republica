import type { EventStatus } from '@republica/validation';
import { cn } from '@republica/ui';
import { CalendarCheck, CalendarX, PencilLine } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const STYLE = {
  draft: { icon: PencilLine, className: 'bg-fg/8 text-fg-muted' },
  published: { icon: CalendarCheck, className: 'bg-positive/10 text-positive' },
  cancelled: { icon: CalendarX, className: 'bg-negative/10 text-negative' },
} as const;

/** Estado de um evento com ícone + texto (a cor nunca é a única pista, WCAG 1.4.1). */
export async function EventStatusBadge({ status }: { status: EventStatus }) {
  const t = await getTranslations('admin.events.status');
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
