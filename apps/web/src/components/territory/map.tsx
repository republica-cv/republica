import { IslandsMap, type MapLinkProps } from '@republica/ui';
import type { TerritorySummary } from '@republica/validation';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { islandPath, municipalityPath } from '@/lib/territory/paths';
import { activeMunicipalities, placeNames } from './units';

const renderLink = ({ href, className, tabIndex, children }: MapLinkProps) => (
  <Link href={href} className={className} tabIndex={tabIndex}>
    {children}
  </Link>
);

/**
 * O mapa das ilhas na web (3.3b): no arquipélago, um clique leva à ilha; numa ilha, ao
 * concelho. A navegação acessível é a lista que a página mostra ao lado.
 */
export async function TerritoryMap({
  summary,
  island,
  current,
}: {
  summary: TerritorySummary;
  island?: string;
  current?: string;
}) {
  const t = await getTranslations('territory');
  return (
    <div className="flex flex-col gap-2">
      <IslandsMap
        island={island}
        current={current}
        names={placeNames(summary)}
        active={activeMunicipalities(summary)}
        hrefOf={(m, i) => (island ? municipalityPath(i, m) : islandPath(i))}
        renderLink={renderLink}
        legend={{
          active: t('legend.active'),
          inactive: t('legend.inactive'),
          current: t('legend.current'),
        }}
      />
      <p className="text-caption text-fg-muted">{t('mapSource')}</p>
    </div>
  );
}
