import type { ContentStatus, ProposalStatus } from '@republica/validation';
import { cva } from 'class-variance-authority';
import {
  Archive,
  CircleCheck,
  Eye,
  Flag,
  Globe,
  Hammer,
  MessagesSquare,
  PencilLine,
  type LucideIcon,
} from 'lucide-react';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'bg-fg/8 text-fg-muted',
        info: 'bg-link/10 text-link',
        success: 'bg-positive/10 text-positive',
        warning: 'bg-caution/10 text-caution',
      },
    },
  },
);

type Tone = 'neutral' | 'info' | 'success' | 'warning';

/** Estados de propostas e de conteúdo editorial (notícias, documentos). */
export type BadgeStatus = ProposalStatus | ContentStatus;

/** Cada estado tem ícone + texto + cor: a cor nunca é a única pista (WCAG 1.4.1). */
const STATUS_STYLE: Record<BadgeStatus, { tone: Tone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: PencilLine },
  in_review: { tone: 'warning', icon: Eye },
  public: { tone: 'info', icon: Globe },
  in_consultation: { tone: 'info', icon: MessagesSquare },
  approved: { tone: 'success', icon: CircleCheck },
  implementation: { tone: 'warning', icon: Hammer },
  completed: { tone: 'success', icon: Flag },
  archived: { tone: 'neutral', icon: Archive },
  published: { tone: 'success', icon: Globe },
};

export interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  status: BadgeStatus;
  /** Texto já traduzido (ex.: `t('proposals.status.approved')`). Nunca texto fixo. */
  label: string;
}

export function StatusBadge({ status, label, className, ...props }: StatusBadgeProps) {
  const { tone, icon: Icon } = STATUS_STYLE[status];
  return (
    <span data-status={status} className={cn(badgeVariants({ tone }), className)} {...props}>
      <Icon aria-hidden />
      {label}
    </span>
  );
}
