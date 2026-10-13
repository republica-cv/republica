import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

interface StateProps {
  /** Texto já traduzido. */
  message: string;
  /** Ação opcional (ex.: botão "Tentar novamente"). */
  action?: ReactNode;
  icon?: LucideIcon;
  className?: string;
}

/** Estado vazio: não há conteúdo (especificação §51). */
export function EmptyState({ message, action, icon: Icon = Inbox, className }: StateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-8 text-center', className)}>
      <Icon aria-hidden className="size-8 text-fg-muted" />
      <p className="text-body-sm text-fg-muted">{message}</p>
      {action}
    </div>
  );
}

/** Estado de erro: anunciado a leitores de ecrã (role="alert"). */
export function ErrorState({ message, action, icon: Icon = CircleAlert, className }: StateProps) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center gap-3 px-4 py-8 text-center', className)}
    >
      <Icon aria-hidden className="size-8 text-negative" />
      <p className="text-body-sm text-fg">{message}</p>
      {action}
    </div>
  );
}

/** Esqueleto de carregamento. `label` é lido pelos leitores de ecrã. */
export function LoadingState({
  label,
  lines = 3,
  className,
}: {
  label: string;
  lines?: number;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" className={cn('flex flex-col gap-3 p-4', className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          aria-hidden
          className="h-4 animate-pulse rounded-md bg-fg/10 motion-reduce:animate-none"
          style={{ width: `${100 - i * 15}%` }}
        />
      ))}
    </div>
  );
}
