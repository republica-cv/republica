export interface MapPoint {
  x: number;
  y: number;
}

export interface MapBox extends MapPoint {
  width: number;
  height: number;
}

/** Um concelho: o contorno (SVG `d`) e o ponto onde pôr o nome. */
export interface MapMunicipality {
  slug: string;
  d: string;
  center: MapPoint;
}

/**
 * Onde pôr o nome da ilha: o ponto fica por cima (`above`) ou por baixo (`below`) da ilha,
 * e o texto alinha-se nele pelo início, pelo meio ou pelo fim.
 */
export interface MapLabel extends MapPoint {
  position: 'above' | 'below';
  align: 'start' | 'middle' | 'end';
}

export interface MapIsland {
  slug: string;
  /** Retângulo que contém a ilha (com os ilhéus), no sistema de coordenadas do mapa. */
  box: MapBox;
  label: MapLabel;
  municipalities: MapMunicipality[];
}

export interface CapeVerdeMap {
  width: number;
  height: number;
  islands: MapIsland[];
}
