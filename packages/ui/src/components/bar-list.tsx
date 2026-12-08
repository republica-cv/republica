import { cn } from '../lib/cn';

export interface BarItem {
  key: string;
  label: string;
  /** Para o comprimento da barra (não se mostra). */
  value: number;
  /** O valor tal como se lê ("12 500,00 CVE"). */
  display: string;
  /** Texto secundário (ex.: "3 entradas"). */
  detail?: string | undefined;
}

/**
 * Barras horizontais de grandeza (Transparência, 3.2): uma só cor (`chart`), barra fina
 * com a ponta arredondada, rótulo e valor em texto (nunca na cor da série). A barra é
 * decorativa: a lista lê-se com o rótulo e o valor, sem depender da cor nem do tamanho.
 */
export function BarList({
  items,
  label,
  className,
}: {
  items: readonly BarItem[];
  /** Nome da lista para leitores de ecrã. */
  label: string;
  className?: string;
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  return (
    <ul aria-label={label} className={cn('flex flex-col gap-3', className)}>
      {items.map((i) => (
        <li key={i.key} className="flex flex-col gap-1">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
            <span className="text-fg">{i.label}</span>
            <span className="font-semibold text-fg tabular-nums">
              {i.display}
              {i.detail && <span className="font-normal text-fg-muted"> · {i.detail}</span>}
            </span>
          </p>
          <div aria-hidden className="h-3 rounded-r-sm bg-fg/5">
            <div
              className="h-full rounded-r-sm bg-chart"
              style={{ width: `${max > 0 ? Math.max(1, Math.round((i.value / max) * 100)) : 0}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
