import { describe, expect, it } from 'vitest';
import { indicatorValuesText, parseDecimal, parseIndicatorValues } from './indicator-import';

/** Valores colados no painel (3.1c): folha de cálculo ou o CSV exportado. */
describe('importar valores de um indicador', () => {
  it('números com vírgula ou ponto e espaços de milhares', () => {
    expect(parseDecimal('12,3')).toBe(12.3);
    expect(parseDecimal('1 234,5')).toBe(1234.5);
    expect(parseDecimal('1.234,5')).toBe(1234.5);
    expect(parseDecimal('-0.7')).toBe(-0.7);
    expect(parseDecimal('12 %')).toBeNull();
    expect(parseDecimal('')).toBeNull();
  });

  it('folha de cálculo: tabulação ou ponto e vírgula, nota opcional', () => {
    const parsed = parseIndicatorValues('2021\t14,5\n2022;13\n\n2023;12,3;provisório', 'year');
    expect(parsed).toEqual({
      values: [
        { period: '2021', value: 14.5 },
        { period: '2022', value: 13 },
        { period: '2023', value: 12.3, note: 'provisório' },
      ],
      errors: [],
    });
  });

  it('o CSV exportado volta a entrar tal como está', () => {
    const csv = [
      'indicator,period,value,unit,source,source_url,note',
      'x,2024-T1,1.2,%,"Fonte, com vírgula",https://example.org,',
      'x,2024-T2,1.8,%,Fonte,https://example.org,"revisto, ""final"""',
    ].join('\r\n');
    expect(parseIndicatorValues(csv, 'quarter').values).toEqual([
      { period: '2024-T1', value: 1.2 },
      { period: '2024-T2', value: 1.8, note: 'revisto, "final"' },
    ]);
  });

  it('assinala a linha e o problema; o resto passa', () => {
    const parsed = parseIndicatorValues(
      '2024-01;1\n2024-13;2\n2024-02;dois\n2024-01;3\nsó',
      'month',
    );
    expect(parsed.values).toEqual([{ period: '2024-01', value: 1 }]);
    expect(parsed.errors).toEqual([
      { line: 2, issue: 'period' },
      { line: 3, issue: 'value' },
      { line: 4, issue: 'duplicate' },
      { line: 5, issue: 'columns' },
    ]);
  });

  it('o texto para o editor volta a dar os mesmos valores', () => {
    const values = [
      { period: '2023', value: 12.3, note: 'provisório' },
      { period: '2024', value: -0.5, note: null },
    ];
    const text = indicatorValuesText(values);
    expect(text).toBe('2023;12,3;provisório\n2024;-0,5');
    expect(parseIndicatorValues(text, 'year').values).toEqual([
      { period: '2023', value: 12.3, note: 'provisório' },
      { period: '2024', value: -0.5 },
    ]);
  });
});
