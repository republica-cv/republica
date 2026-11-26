import type { MatchReasons, VolunteerArea, VolunteerAvailability } from '@republica/validation';

/**
 * Matching do voluntariado (entrega 2.10): áreas + competências + disponibilidade + lugar
 * aproximado (concelho e ilha, nunca a localização exata). Corre só no servidor; a pessoa vê
 * porque uma oportunidade lhe é sugerida, nunca dados de outras pessoas.
 */

export interface MatchVolunteer {
  areas: readonly VolunteerArea[];
  skills: readonly string[];
  availability: readonly VolunteerAvailability[];
  remote: boolean;
  municipalityId: string | null;
  regionId: string | null;
}

export interface MatchOpportunity {
  areas: readonly VolunteerArea[];
  skills: readonly string[];
  availability: readonly VolunteerAvailability[];
  remote: boolean;
  municipalityId: string | null;
  regionId: string | null;
}

/** "Fotografia " ≈ "fotografia": sem acentos, maiúsculas nem espaços nas pontas. */
export const normalizeSkill = (skill: string) =>
  skill
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Pontos de cada coincidência (as áreas e as competências pesam mais do que o resto). */
const WEIGHT = { area: 3, skill: 2, availability: 1, municipality: 3, island: 1, remote: 2 };

/**
 * Quanto uma oportunidade serve a um voluntário, e porquê; null quando não serve (nada em
 * comum, ou é presencial noutra ilha e não se faz à distância).
 */
export function matchScore(
  v: MatchVolunteer,
  o: MatchOpportunity,
): { score: number; reasons: MatchReasons } | null {
  const areas = o.areas.filter((a) => v.areas.includes(a));
  const mine = new Set(v.skills.map(normalizeSkill));
  const skills = o.skills.filter((s) => mine.has(normalizeSkill(s)));
  if (areas.length === 0 && skills.length === 0) return null;

  let place: MatchReasons['place'] = null;
  let placeScore = 0;
  if (o.municipalityId) {
    if (v.municipalityId === o.municipalityId) {
      place = 'same_municipality';
      placeScore = WEIGHT.municipality;
    } else if (v.regionId !== null && v.regionId === o.regionId) {
      place = 'same_island';
      placeScore = WEIGHT.island;
    } else if (o.remote && v.remote) {
      place = 'remote';
      placeScore = WEIGHT.remote;
    } else {
      return null;
    }
  } else if (o.remote && v.remote) {
    place = 'remote';
    placeScore = WEIGHT.remote;
  }

  const availability = o.availability.filter((a) => v.availability.includes(a));
  const score =
    areas.length * WEIGHT.area +
    skills.length * WEIGHT.skill +
    (availability.length > 0 ? WEIGHT.availability : 0) +
    placeScore;
  return { score, reasons: { areas, skills, availability, place } };
}
