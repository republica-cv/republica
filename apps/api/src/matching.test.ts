import { describe, expect, it } from 'vitest';
import { matchScore, type MatchOpportunity, type MatchVolunteer } from './lib/matching.ts';

/** Matching do voluntariado (2.10): o que coincide e porquê, sem localização exata. */
describe('matching do voluntariado', () => {
  const volunteer: MatchVolunteer = {
    areas: ['communication', 'design'],
    skills: ['Fotografia', 'Redes sociais'],
    availability: ['weekend'],
    remote: true,
    municipalityId: 'praia',
    regionId: 'santiago',
  };
  const opportunity: MatchOpportunity = {
    areas: ['communication'],
    skills: ['fotografia '],
    availability: ['weekend', 'weekday_evening'],
    remote: false,
    municipalityId: 'praia',
    regionId: 'santiago',
  };

  it('mesmo concelho: áreas, competências (sem acentos nem maiúsculas) e disponibilidade', () => {
    expect(matchScore(volunteer, opportunity)).toEqual({
      score: 3 + 2 + 1 + 3,
      reasons: {
        areas: ['communication'],
        skills: ['fotografia '],
        availability: ['weekend'],
        place: 'same_municipality',
      },
    });
  });

  it('outro concelho da mesma ilha conta menos; noutra ilha só se for à distância', () => {
    const other = { ...opportunity, municipalityId: 'tarrafal' };
    expect(matchScore(volunteer, other)?.reasons.place).toBe('same_island');
    const sal = { ...opportunity, municipalityId: 'sal', regionId: 'sal' };
    expect(matchScore(volunteer, sal)).toBeNull();
    expect(matchScore(volunteer, { ...sal, remote: true })?.reasons.place).toBe('remote');
    expect(matchScore({ ...volunteer, remote: false }, { ...sal, remote: true })).toBeNull();
  });

  it('nada em comum (áreas nem competências): não se sugere', () => {
    expect(
      matchScore(volunteer, { ...opportunity, areas: ['legal'], skills: ['direito'] }),
    ).toBeNull();
  });

  it('diáspora: oportunidades nacionais à distância', () => {
    const diaspora = { ...volunteer, municipalityId: null, regionId: null };
    const national = { ...opportunity, municipalityId: null, regionId: null, remote: true };
    expect(matchScore(diaspora, national)?.reasons.place).toBe('remote');
    expect(matchScore(diaspora, opportunity)).toBeNull();
  });
});
