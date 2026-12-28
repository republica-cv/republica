import type { TerritoryUnitStatus } from '@republica/validation';
import { cn } from '@republica/ui';
import { Archive, Globe2, PencilLine } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

const STYLE = {
  draft: { icon: PencilLine, className: 'bg-fg/8 text-fg-muted' },
  published: { icon: Globe2, className: 'bg-positive/10 text-positive' },
  archived: { icon: Archive, className: 'bg-link/10 text-link' },
} as const;

/** Estado de um núcleo ou comunidade com ícone + texto (a cor nunca é a única pista). */
export async function TerritoryStatusBadge({ status }: { status: TerritoryUnitStatus }) {
  const t = await getTranslations('admin.territory.status');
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
