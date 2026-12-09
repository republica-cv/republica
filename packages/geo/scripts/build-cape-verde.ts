/**
 * Gera src/cape-verde.generated.ts (o mapa de Cabo Verde) a partir do Natural Earth
 * 1:10m «Admin 1 – States, Provinces» (domínio público, https://www.naturalearthdata.com).
 *
 * O ficheiro de origem (~40 MB) não fica no repositório. Para regenerar:
 *   curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 *   node packages/geo/scripts/build-cape-verde.ts ne_10m_admin_1_states_provinces.geojson
 *
 * Projeção equirretangular centrada na latitude de Cabo Verde (16° N): numa área tão
 * pequena a deformação não se vê. Coordenadas arredondadas a uma casa decimal.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WIDTH = 1000;
const PADDING = 12;
const LAT0 = 16;
/** Espaço para os nomes por cima de Santo Antão e por baixo do Fogo e da Brava. */
const LABEL_ROOM = 36;
const LABEL_GAP = 8;

/** Concelho → ilha, com os slugs da base de dados (seed: ISLANDS). */
const ISLAND_OF: Record<string, string> = {
  'ribeira-grande': 'santo-antao',
  paul: 'santo-antao',
  'porto-novo': 'santo-antao',
  'sao-vicente': 'sao-vicente',
  'ribeira-brava': 'sao-nicolau',
  'tarrafal-de-sao-nicolau': 'sao-nicolau',
  sal: 'sal',
  'boa-vista': 'boa-vista',
  maio: 'maio',
  praia: 'santiago',
  'ribeira-grande-de-santiago': 'santiago',
  'sao-domingos': 'santiago',
  'santa-catarina': 'santiago',
  'sao-salvador-do-mundo': 'santiago',
  'santa-cruz': 'santiago',
  'sao-lourenco-dos-orgaos': 'santiago',
  'sao-miguel': 'santiago',
  tarrafal: 'santiago',
  'sao-filipe': 'fogo',
  'santa-catarina-do-fogo': 'fogo',
  mosteiros: 'fogo',
  brava: 'brava',
};
/** De noroeste para sudeste, como se leem as ilhas no mapa. */
const ISLAND_ORDER = [
  'santo-antao',
  'sao-vicente',
  'sao-nicolau',
  'sal',
  'boa-vista',
  'maio',
  'santiago',
  'fogo',
  'brava',
];

/** Onde pôr o nome de cada ilha, para não tapar outra nem sair do mapa em ecrãs estreitos. */
const LABELS: Record<string, { position: 'above' | 'below'; align: 'start' | 'middle' | 'end' }> = {
  'santo-antao': { position: 'above', align: 'start' },
  'sao-vicente': { position: 'below', align: 'middle' },
  'sao-nicolau': { position: 'below', align: 'middle' },
  sal: { position: 'below', align: 'end' },
  'boa-vista': { position: 'below', align: 'end' },
  maio: { position: 'below', align: 'middle' },
  santiago: { position: 'below', align: 'middle' },
  fogo: { position: 'below', align: 'middle' },
  brava: { position: 'below', align: 'middle' },
};

/** O mesmo slugify do seed. */
const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

type Position = [number, number];
interface Feature {
  properties: { adm0_a3: string; name: string };
  geometry:
    | { type: 'Polygon'; coordinates: Position[][] }
    | { type: 'MultiPolygon'; coordinates: Position[][][] };
}

const source = process.argv[2];
if (!source) {
  console.error('Uso: node scripts/build-cape-verde.ts <ne_10m_admin_1_states_provinces.geojson>');
  process.exit(1);
}
const features = (JSON.parse(readFileSync(source, 'utf8')) as { features: Feature[] }).features
  .filter((f) => f.properties.adm0_a3 === 'CPV')
  .map((f) => ({
    slug: slugify(f.properties.name),
    polygons: f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
  }));

const missing = Object.keys(ISLAND_OF).filter((slug) => !features.some((f) => f.slug === slug));
const unknown = features.filter((f) => !ISLAND_OF[f.slug]).map((f) => f.slug);
if (missing.length || unknown.length) {
  throw new Error(
    `Concelhos em falta: ${missing.join(', ')}; desconhecidos: ${unknown.join(', ')}`,
  );
}

const cos = Math.cos((LAT0 * Math.PI) / 180);
const all = features.flatMap((f) => f.polygons.flat(2));
const lonMin = Math.min(...all.map(([lon]) => lon));
const lonMax = Math.max(...all.map(([lon]) => lon));
const latMin = Math.min(...all.map(([, lat]) => lat));
const latMax = Math.max(...all.map(([, lat]) => lat));
const scale = (WIDTH - 2 * PADDING) / ((lonMax - lonMin) * cos);
const HEIGHT = Math.ceil((latMax - latMin) * scale + 2 * (PADDING + LABEL_ROOM));
const round = (n: number) => Math.round(n * 10) / 10;
const project = ([lon, lat]: Position): Position => [
  round(PADDING + (lon - lonMin) * cos * scale),
  round(PADDING + LABEL_ROOM + (latMax - lat) * scale),
];

function boxOf(points: Position[]) {
  const x = Math.min(...points.map((p) => p[0]));
  const y = Math.min(...points.map((p) => p[1]));
  return {
    x,
    y,
    width: round(Math.max(...points.map((p) => p[0])) - x),
    height: round(Math.max(...points.map((p) => p[1])) - y),
  };
}

/** Área (absoluta) de um anel exterior. */
function area(ring: Position[]) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i] ?? [0, 0];
    const [x1, y1] = ring[(i + 1) % ring.length] ?? [0, 0];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a / 2);
}

/** Anel → "Mx yLx y…Z", sem pontos repetidos depois do arredondamento. */
function ringPath(ring: Position[]) {
  const points = ring.map(project).filter((p, i, list) => {
    const prev = list[i - 1];
    return i === 0 || !prev || prev[0] !== p[0] || prev[1] !== p[1];
  });
  if (points.length > 1) {
    const [first, last] = [points[0], points.at(-1)];
    if (first && last && first[0] === last[0] && first[1] === last[1]) points.pop();
  }
  return `M${points.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
}

/** Centroide (por área) do maior anel exterior: onde pôr o nome. */
function centroid(polygons: Position[][][]) {
  let best = { area: 0, x: 0, y: 0 };
  for (const polygon of polygons) {
    const ring = (polygon[0] ?? []).map(project);
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i] ?? [0, 0];
      const [x1, y1] = ring[(i + 1) % ring.length] ?? [0, 0];
      const cross = x0 * y1 - x1 * y0;
      a += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
    if (Math.abs(a) > Math.abs(best.area)) best = { area: a, x: cx / (3 * a), y: cy / (3 * a) };
  }
  return { x: round(best.x), y: round(best.y) };
}

const islands = ISLAND_ORDER.map((island) => {
  const municipalities = features
    .filter((f) => ISLAND_OF[f.slug] === island)
    .sort((a, b) => a.slug.localeCompare(b.slug))
    .map((f) => ({
      slug: f.slug,
      d: f.polygons.flatMap((polygon) => polygon.map(ringPath)).join(''),
      center: centroid(f.polygons),
    }));
  const own = features.filter((f) => ISLAND_OF[f.slug] === island);
  const box = boxOf(own.flatMap((f) => f.polygons.flat(1).flatMap((ring) => ring.map(project))));
  // O nome vai junto à ilha principal, sem contar ilhéus (Santa Luzia, em São Vicente).
  const main = boxOf(
    own.flatMap((f) => {
      const rings = f.polygons.map((polygon) => (polygon[0] ?? []).map(project));
      return rings.reduce((a, b) => (area(b) > area(a) ? b : a));
    }),
  );
  const { position, align } = LABELS[island] ?? { position: 'below', align: 'middle' };
  const label = {
    x: round(
      align === 'start' ? main.x : align === 'end' ? main.x + main.width : main.x + main.width / 2,
    ),
    y: round(position === 'above' ? main.y - LABEL_GAP : main.y + main.height + LABEL_GAP),
    position,
    align,
  };
  return { slug: island, box, label, municipalities };
});

const output = `/**
 * GERADO por scripts/build-cape-verde.ts — não editar à mão.
 * Fonte: Natural Earth 1:10m «Admin 1 – States, Provinces» (domínio público,
 * https://www.naturalearthdata.com). Concelhos com os slugs da base de dados.
 */
import type { CapeVerdeMap } from './types';

export const CAPE_VERDE: CapeVerdeMap = ${JSON.stringify({ width: WIDTH, height: HEIGHT, islands })};
`;
writeFileSync(join(root, 'src', 'cape-verde.generated.ts'), output);
console.warn(`Mapa: ${WIDTH}×${HEIGHT}, ${islands.length} ilhas, ${features.length} concelhos.`);
