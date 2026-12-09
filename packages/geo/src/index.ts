/**
 * Mapa de Cabo Verde (entrega 3.3b): as 9 ilhas habitadas e os 22 concelhos, com os slugs
 * da base de dados, a partir do Natural Earth (domínio público). Só contornos administrativos,
 * desenhados no próprio cliente (SVG na web e no computador, react-native-svg no telemóvel):
 * nenhum serviço de mapas de terceiros e nenhuma localização de pessoas.
 */
import { CAPE_VERDE } from './cape-verde.generated';
import type { MapBox, MapIsland } from './types';

export type { CapeVerdeMap, MapBox, MapIsland, MapLabel, MapMunicipality, MapPoint } from './types';
export { CAPE_VERDE };

export function findIsland(slug: string): MapIsland | undefined {
  return CAPE_VERDE.islands.find((island) => island.slug === slug);
}

/** A ilha de um concelho. */
export function islandOfMunicipality(slug: string): MapIsland | undefined {
  return CAPE_VERDE.islands.find((island) => island.municipalities.some((m) => m.slug === slug));
}

/** `viewBox` à volta de um retângulo, com margem (proporção à escolha de quem desenha). */
export function viewBoxOf(box: MapBox, padding = 0): string {
  const r = (n: number) => Math.round(n * 10) / 10;
  return [
    r(box.x - padding),
    r(box.y - padding),
    r(box.width + 2 * padding),
    r(box.height + 2 * padding),
  ].join(' ');
}

/** O mapa inteiro. */
export const CAPE_VERDE_VIEW_BOX = `0 0 ${CAPE_VERDE.width} ${CAPE_VERDE.height}`;
