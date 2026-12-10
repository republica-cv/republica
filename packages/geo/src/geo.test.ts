import { describe, expect, it } from 'vitest';
import { CAPE_VERDE, findIsland, islandOfMunicipality, viewBoxOf } from './index';

describe('mapa de Cabo Verde', () => {
  it('tem as 9 ilhas e os 22 concelhos da base de dados', () => {
    expect(CAPE_VERDE.islands.map((i) => i.slug)).toEqual([
      'santo-antao',
      'sao-vicente',
      'sao-nicolau',
      'sal',
      'boa-vista',
      'maio',
      'santiago',
      'fogo',
      'brava',
    ]);
    const municipalities = CAPE_VERDE.islands.flatMap((i) => i.municipalities.map((m) => m.slug));
    expect(municipalities).toHaveLength(22);
    expect(findIsland('santiago')?.municipalities).toHaveLength(9);
    expect(islandOfMunicipality('tarrafal')?.slug).toBe('santiago');
    expect(islandOfMunicipality('tarrafal-de-sao-nicolau')?.slug).toBe('sao-nicolau');
    expect(islandOfMunicipality('ribeira-grande')?.slug).toBe('santo-antao');
  });

  it('contornos e nomes dentro do mapa', () => {
    for (const island of CAPE_VERDE.islands) {
      const { box } = island;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(CAPE_VERDE.height);
      for (const m of island.municipalities) {
        expect(m.d).toMatch(/^M[\d. L]+Z(M[\d. L]+Z)*$/);
        expect(m.center.x).toBeGreaterThanOrEqual(box.x);
        expect(m.center.x).toBeLessThanOrEqual(box.x + box.width);
        expect(m.center.y).toBeGreaterThanOrEqual(box.y);
        expect(m.center.y).toBeLessThanOrEqual(box.y + box.height);
      }
    }
  });

  it('viewBox com margem', () => {
    expect(viewBoxOf({ x: 10, y: 20, width: 100, height: 50 }, 5)).toBe('5 15 110 60');
  });
});
