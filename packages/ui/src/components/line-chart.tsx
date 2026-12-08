'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { labelIndices } from '../lib/chart';
import { cn } from '../lib/cn';

/** Um ponto: o texto já vem formatado no idioma de quem lê (o servidor formata). */
export interface ChartPoint {
  key: string;
  /** Período ("2024", "2.º trimestre de 2024", "março de 2024"). */
  label: string;
  /** Rótulo curto no eixo ("2024", "T2 2024", "mar 2024"). */
  short: string;
  value: number;
  /** Valor formatado com a unidade ("12,1 %"). */
  display: string;
  note?: string | null | undefined;
}

export interface ChartTick {
  value: number;
  label: string;
}

const HEIGHT = 240;
const MARGIN = { top: 16, bottom: 28 };
/** Largura aproximada de um carácter do texto do eixo (12px). */
const CHAR = 7;

/**
 * Gráfico de linha de uma série (Observatório, 3.1). Uma só cor (sem legenda: o título
 * diz o que é), linha de 2px, área suave quando a escala começa no zero, ponto no último
 * valor com o rótulo. Rato, toque ou teclado (setas, Home, End) mostram o valor de cada
 * período. Nunca é a única forma de ler os valores: a página mostra também a tabela.
 *
 * `label` descreve o gráfico (o que mostra e de quando a quando).
 */
export function LineChart({
  points,
  ticks,
  label,
  className,
}: {
  points: readonly ChartPoint[];
  ticks: readonly ChartTick[];
  /** Descrição do gráfico para leitores de ecrã (o que mostra e de quando a quando). */
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const min = ticks[0]?.value ?? 0;
  const max = ticks[ticks.length - 1]?.value ?? 1;
  const last = points[points.length - 1];
  const left = Math.max(...ticks.map((t) => t.label.length), 1) * CHAR + 12;
  const right = (last?.display.length ?? 4) * CHAR + 16;
  const plotW = Math.max(40, width - left - right);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (i: number) =>
    left + (points.length <= 1 ? plotW / 2 : (i * plotW) / (points.length - 1));
  const y = (v: number) => MARGIN.top + ((max - v) / (max - min || 1)) * plotH;
  const baseline = y(Math.min(Math.max(0, min), max));

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join(' ');
  // Área só se a escala começar (ou acabar) no zero: senão exageraria as diferenças.
  const area =
    min === 0 || max === 0
      ? `${line} L${x(points.length - 1)},${baseline} L${x(0)},${baseline} Z`
      : null;
  const shown = labelIndices(points.length, Math.max(2, Math.floor(plotW / 72)));

  function nearest(clientX: number) {
    const box = ref.current?.getBoundingClientRect();
    if (!box || points.length === 0) return null;
    const px = clientX - box.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    }
    return best;
  }

  const onPointer = (e: PointerEvent<HTMLDivElement>) => setActive(nearest(e.clientX));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = points.length;
    if (n === 0) return;
    const current = active ?? n - 1;
    const next =
      e.key === 'ArrowLeft'
        ? Math.max(0, current - 1)
        : e.key === 'ArrowRight'
          ? Math.min(n - 1, current + 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };

  const point = active === null ? null : points[active];
  const current = points[active ?? points.length - 1];
  const tipLeft = active === null ? 0 : x(active);
  const flip = tipLeft > width - 180;

  return (
    <div
      ref={ref}
      className={cn(
        'relative w-full touch-pan-y rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
        className,
      )}
      // Como um seletor: as setas percorrem os períodos (o mesmo que o rato mostra) e o
      // leitor de ecrã anuncia "período: valor".
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, points.length - 1)}
      aria-valuenow={active ?? points.length - 1}
      aria-valuetext={
        current
          ? `${current.label}: ${current.display}${current.note ? ` (${current.note})` : ''}`
          : undefined
      }
      onPointerMove={onPointer}
      onPointerDown={onPointer}
      onPointerLeave={() => setActive(null)}
      onFocus={() => setActive((a) => a ?? points.length - 1)}
      onBlur={() => setActive(null)}
      onKeyDown={onKey}
    >
      <svg
        aria-hidden
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className="block max-w-full overflow-visible"
      >
        {ticks.map((t) => (
          <g key={t.value}>
            <line
              x1={left}
              x2={left + plotW}
              y1={y(t.value)}
              y2={y(t.value)}
              className="stroke-line"
              strokeWidth={1}
            />
            <text
              x={left - 8}
              y={y(t.value)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-fg-muted text-caption tabular-nums"
            >
              {t.label}
            </text>
          </g>
        ))}
        {shown.map((i) => (
          <text
            key={points[i]?.key}
            x={x(i)}
            y={HEIGHT - 8}
            textAnchor={
              i === 0 && points.length > 1 ? 'start' : i === points.length - 1 ? 'end' : 'middle'
            }
            className="fill-fg-muted text-caption"
          >
            {points[i]?.short}
          </text>
        ))}
        {area && <path d={area} className="fill-chart/10" />}
        <path
          d={line}
          className="fill-none stroke-chart"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {point && active !== null && (
          <line
            x1={x(active)}
            x2={x(active)}
            y1={MARGIN.top}
            y2={MARGIN.top + plotH}
            className="stroke-fg-muted"
            strokeWidth={1}
          />
        )}
        {last && (
          <>
            <circle
              cx={x(points.length - 1)}
              cy={y(last.value)}
              r={4}
              className="fill-chart stroke-card"
              strokeWidth={2}
            />
            <text
              x={x(points.length - 1) + 10}
              y={y(last.value)}
              dominantBaseline="middle"
              className="fill-fg text-caption font-semibold"
            >
              {last.display}
            </text>
          </>
        )}
        {point && active !== null && active !== points.length - 1 && (
          <circle
            cx={x(active)}
            cy={y(point.value)}
            r={4}
            className="fill-chart stroke-card"
            strokeWidth={2}
          />
        )}
      </svg>
      {point && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-2 z-10 flex min-w-32 flex-col gap-0.5 rounded-md border border-line bg-card px-3 py-2 shadow-md"
          style={flip ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
        >
          <span className="text-body-sm font-semibold text-fg">{point.display}</span>
          <span className="text-caption text-fg-muted">{point.label}</span>
          {point.note && <span className="text-caption text-fg-muted">{point.note}</span>}
        </div>
      )}
    </div>
  );
}
