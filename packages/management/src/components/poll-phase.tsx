import type { AdminPoll } from '@republica/validation';
import { cn } from '@republica/ui';
import { CircleDot, Lock, PencilLine } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const STYLE = {
  draft: { icon: PencilLine, className: 'bg-fg/8 text-fg-muted' },
  open: { icon: CircleDot, className: 'bg-positive/10 text-positive' },
  closed: { icon: Lock, className: 'bg-link/10 text-link' },
} as const;

/** Fase de uma sondagem com ícone + texto (a cor nunca é a única pista, WCAG 1.4.1). */
export async function PollPhaseBadge({ phase }: { phase: AdminPoll['phase'] }) {
  const t = await getTranslations('admin.polls.phase');
  const { icon: Icon, className } = STYLE[phase];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption whitespace-nowrap',
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {t(phase)}
    </span>
  );
}
