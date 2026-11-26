import { describe, expect, it } from 'vitest';
import { escapeText, eventIcs, fold } from './lib/ics.ts';

/** Ficheiro de calendário (2.9): o formato que as aplicações de calendário aceitam. */
describe('calendário (.ics)', () => {
  const event = {
    uid: 'id@republica',
    title: 'Encontro; com vírgulas, e acentos',
    description: 'Linha 1\nLinha 2',
    startsAt: new Date('2026-12-10T19:00:00.000Z'),
    endsAt: new Date('2026-12-10T21:00:00.000Z'),
    location: 'Sala, Praia',
    url: 'https://republica.example/agenda/encontro',
    cancelled: false,
    updatedAt: new Date('2026-11-26T10:00:00.000Z'),
  };

  it('horas em UTC, texto escapado, lembretes e fim de linha CRLF', () => {
    const ics = eventIcs(event);
    expect(ics).toContain('DTSTART:20261210T190000Z\r\n');
    expect(ics).toContain('SUMMARY:Encontro\\; com vírgulas\\, e acentos');
    expect(ics).toContain('DESCRIPTION:Linha 1\\nLinha 2');
    expect(ics).toContain('LOCATION:Sala\\, Praia');
    expect(ics).toContain('TRIGGER:-PT1H');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.split('\r\n').filter((l) => l === 'BEGIN:VALARM')).toHaveLength(2);
  });

  it('cancelado: estado CANCELLED e sem lembretes', () => {
    const ics = eventIcs({ ...event, cancelled: true });
    expect(ics).toContain('STATUS:CANCELLED');
    expect(ics).not.toContain('VALARM');
  });

  it('linhas longas dobradas a 75 octetos (os acentos contam 2)', () => {
    const line = `SUMMARY:${'á'.repeat(100)}`;
    const folded = fold(line).split('\r\n');
    for (const part of folded) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
    expect(escapeText('a\\b')).toBe('a\\\\b');
  });
});
