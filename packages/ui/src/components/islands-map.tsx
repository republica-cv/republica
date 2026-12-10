import { CAPE_VERDE, CAPE_VERDE_VIEW_BOX, findIsland, viewBoxOf } from '@republica/geo';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/** O que cada app usa para navegar (Next `Link`, TanStack `Link`…). */
export interface MapLinkProps {
  href: string;
  className: string;
  tabIndex: -1;
  children: ReactNode;
}

export interface IslandsMapProps {
  /** Mostrar só esta ilha (os seus concelhos), ampliada; sem ela, o arquipélago. */
  island?: string | undefined;
  /** Nomes das ilhas e dos concelhos por slug (vêm da API). */
  names: Readonly<Record<string, string>>;
  /** Concelhos com núcleo (slugs). */
  active: ReadonlySet<string>;
  /** Concelho em destaque (a página em que se está). */
  current?: string | undefined;
  /** Para onde vai um clique num concelho (no arquipélago, a ilha; na ilha, o concelho). */
  hrefOf: (municipality: string, island: string) => string;
  renderLink: (props: MapLinkProps) => ReactNode;
  legend: { active: string; inactive: string; current?: string | undefined };
  className?: string;
}

const ALIGN = { start: '', middle: '-translate-x-1/2', end: '-translate-x-full' } as const;

/**
 * Mapa de Cabo Verde (Território, 3.3b) desenhado a partir do Natural Earth, sem serviços
 * de terceiros: cada concelho com núcleo na cor da série (`chart`), os outros neutros.
 * O mapa é um atalho para o rato e o toque (links fora da ordem do teclado e escondidos
 * dos leitores de ecrã): a página tem sempre ao lado a lista com os mesmos dados, que é a
 * navegação acessível. A legenda diz o que significa cada cor (nunca só a cor).
 */
export function IslandsMap({
  island,
  names,
  active,
  current,
  hrefOf,
  renderLink,
  legend,
  className,
}: IslandsMapProps) {
  const one = island ? findIsland(island) : undefined;
  const islands = one ? [one] : CAPE_VERDE.islands;
  const viewBox = one
    ? viewBoxOf(one.box, Math.max(one.box.width, one.box.height) * 0.06)
    : CAPE_VERDE_VIEW_BOX;
  const fill = (slug: string) =>
    slug === current ? 'fill-brand' : active.has(slug) ? 'fill-chart' : 'fill-fg/20';

  return (
    <figure className={cn('flex flex-col gap-3', className)}>
      <div aria-hidden className="relative">
        <svg
          viewBox={viewBox}
          className={cn('block w-full', one ? 'h-64 tablet:h-80' : 'h-auto')}
          focusable="false"
        >
          {islands.map((i) =>
            i.municipalities.map((m) => (
              <g key={m.slug}>
                {renderLink({
                  href: hrefOf(m.slug, i.slug),
                  tabIndex: -1,
                  className: 'outline-none',
                  children: (
                    <path
                      d={m.d}
                      className={cn(
                        fill(m.slug),
                        'stroke-card transition-opacity hover:opacity-75',
                      )}
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    >
                      <title>{names[m.slug] ?? m.slug}</title>
                    </path>
                  ),
                })}
              </g>
            )),
          )}
        </svg>
        {!one &&
          islands.map((i) => (
            <span
              key={i.slug}
              className={cn(
                'absolute',
                ALIGN[i.label.align],
                i.label.position === 'above' && '-translate-y-full',
              )}
              style={{
                left: `${(i.label.x / CAPE_VERDE.width) * 100}%`,
                top: `${(i.label.y / CAPE_VERDE.height) * 100}%`,
              }}
            >
              {renderLink({
                href: hrefOf(i.municipalities[0]?.slug ?? '', i.slug),
                tabIndex: -1,
                className:
                  'block rounded-sm bg-card/80 px-1 text-caption font-semibold whitespace-nowrap text-fg hover:underline',
                children: names[i.slug] ?? i.slug,
              })}
            </span>
          ))}
      </div>
      <figcaption>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-fg-muted">
          {current && legend.current && (
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm bg-brand" />
              {legend.current}
            </li>
          )}
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-sm bg-chart" />
            {legend.active}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-sm bg-fg/20" />
            {legend.inactive}
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}
