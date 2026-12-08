import { describe, expect, it } from 'vitest';
import {
  indicatorCreateSchema,
  indicatorValuesPutSchema,
  parsePeriod,
  periodKey,
} from './indicators';

/** Observatório (3.1): períodos por frequência e nunca números sem fonte. */
describe('indicadores', () => {
  it('períodos: ano, trimestre e mês vão e voltam; formas erradas são recusadas', () => {
    expect(parsePeriod('2024', 'year')).toEqual({ year: 2024, month: 1 });
    expect(parsePeriod('2024-T3', 'quarter')).toEqual({ year: 2024, month: 7 });
    expect(parsePeriod('2024-03', 'month')).toEqual({ year: 2024, month: 3 });
    expect(periodKey(2024, 7, 'quarter')).toBe('2024-T3');
    expect(periodKey(2024, 3, 'month')).toBe('2024-03');
    expect(periodKey(2024, 1, 'year')).toBe('2024');
    for (const [period, frequency] of [
      ['2024-03', 'year'],
      ['2024-T5', 'quarter'],
      ['2024-13', 'month'],
      ['1850', 'year'],
      ['24', 'year'],
    ] as const) {
      expect(parsePeriod(period, frequency)).toBeNull();
    }
  });

  it('criar exige fonte https e metodologia; aplica as predefinições', () => {
    const base = {
      theme: 'unemployment',
      title: '[DEMO] Taxa de desemprego',
      unit: '%',
      sourceName: '[DEMO] Fonte fictícia',
      sourceUrl: 'https://example.org/dados',
      methodology: '[DEMO] Inquérito ao emprego, média anual, população com 15 ou mais anos.',
    };
    const parsed = indicatorCreateSchema.parse(base);
    expect(parsed).toMatchObject({ decimals: 1, frequency: 'year' });
    expect(
      indicatorCreateSchema.safeParse({ ...base, sourceUrl: 'http://example.org' }).success,
    ).toBe(false);
    expect(indicatorCreateSchema.safeParse({ ...base, methodology: 'curta' }).success).toBe(false);
    expect(indicatorCreateSchema.safeParse({ ...base, sourceName: undefined }).success).toBe(false);
  });

  it('valores: períodos repetidos e números impossíveis são recusados', () => {
    expect(
      indicatorValuesPutSchema.safeParse({
        values: [
          { period: '2023', value: 12.1 },
          { period: '2023', value: 11.9 },
        ],
      }).success,
    ).toBe(false);
    expect(
      indicatorValuesPutSchema.safeParse({ values: [{ period: '2023', value: 1e15 }] }).success,
    ).toBe(false);
    expect(
      indicatorValuesPutSchema.safeParse({ values: [{ period: '2023', value: -2.5, note: 'p' }] })
        .success,
    ).toBe(true);
  });
});
