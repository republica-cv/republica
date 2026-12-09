import { API_ERROR_CODES, PROPOSAL_STATUSES } from '@republica/validation';
import { describe, expect, it } from 'vitest';
import en from '../messages/en.json' with { type: 'json' };
import ptPT from '../messages/pt-PT.json' with { type: 'json' };
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  formatMoney,
  formatNumber,
  formatPercent,
  getMessages,
  UI_LOCALES,
} from './index';
import {
  formatEventDay,
  formatEventStart,
  formatEventWhen,
  formatAmount,
  formatIndicatorValue,
  formatPeriod,
  indicatorChange,
  isoToZonedInput,
  zonedInputToIso,
} from './format';

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  );
}

function values(tree: Tree): string[] {
  return Object.values(tree).flatMap((v) => (typeof v === 'string' ? [v] : values(v)));
}

describe('mensagens', () => {
  it('todos os idiomas têm exatamente as mesmas chaves que o idioma base (pt-PT)', () => {
    const base = keys(ptPT).sort();
    for (const locale of UI_LOCALES) {
      expect(keys(getMessages(locale) as Tree).sort(), locale).toEqual(base);
    }
  });

  it('nenhuma mensagem está vazia', () => {
    for (const tree of [ptPT, en]) {
      expect(values(tree).filter((v) => v.trim() === '')).toEqual([]);
    }
  });

  it('as variáveis ICU coincidem entre idiomas', () => {
    // Só variáveis ({count} ou {count, plural, …}); o texto das formas plurais não conta.
    const vars = (s: string) =>
      [...s.matchAll(/(?<!(?:zero|one|two|few|many|other|=\d+)\s?)\{(\w+)\s*[,}]/g)]
        .map((m) => m[1])
        .sort();
    // Listas calculadas uma vez (dentro do ciclo, o teste ficava quadrático e lento no CI).
    const enValues = values(en);
    const ptValues = values(ptPT);
    const enMap = new Map(keys(en).map((k, i) => [k, enValues[i] ?? '']));
    keys(ptPT).forEach((k, i) => {
      expect(vars(enMap.get(k) ?? ''), k).toEqual(vars(ptValues[i] ?? ''));
    });
  });

  it('há rótulo para todos os estados de proposta e códigos de erro da API', () => {
    for (const s of PROPOSAL_STATUSES) expect(ptPT.proposals.status).toHaveProperty(s);
    for (const c of API_ERROR_CODES) expect(ptPT.errors).toHaveProperty(c);
  });

  it('idioma desconhecido cai no idioma base', () => {
    expect(getMessages('de')).toBe(getMessages('pt-PT'));
  });
});

describe('formatFileSize', () => {
  it('kB abaixo de 1 MB (nunca "0"), MB com uma casa, no idioma de quem lê', () => {
    expect(formatFileSize(39, 'pt-PT')).toBe('1 kB');
    expect(formatFileSize(38 * 1024, 'en')).toBe('38 kB');
    expect(formatFileSize(1_258_291, 'pt-PT')).toBe('1,2 MB');
    expect(formatFileSize(1_258_291, 'en')).toBe('1.2 MB');
  });
});

describe('Transparência (3.2): montantes exatos em CVE', () => {
  it('duas casas e a moeda, no formato do idioma', () => {
    expect(formatAmount('1500.50', 'pt-PT')).toMatch(/^1500,50\sCVE$/);
    expect(formatAmount('45000', 'pt-PT')).toMatch(/^45\s000,00\sCVE$/);
    expect(formatAmount('1500.5', 'en')).toMatch(/^CVE\s1,500\.50$/);
  });
});

describe('Observatório (3.1): valores e períodos', () => {
  const quarter = (q: number, y: number) => `T${q} ${y}`;
  it('valor com as casas decimais e a unidade', () => {
    expect(formatIndicatorValue(12.1, 1, '%', 'pt-PT')).toBe('12,1%');
    expect(formatIndicatorValue(12.1, 1, '%', 'en')).toBe('12.1%');
    expect(formatIndicatorValue(61000, 0, 'hóspedes', 'en')).toBe('61,000 hóspedes');
  });

  it('variação neutra; numa percentagem, em pontos percentuais', () => {
    const base = { decimals: 1, frequency: 'year' as const };
    const pct = {
      ...base,
      unit: '%',
      latest: { period: '2023', value: 12.3 },
      previous: { period: '2022', value: 13 },
    };
    expect(indicatorChange(pct, 'pt-PT', { pp: 'p.p.', quarter })).toEqual({
      direction: 'down',
      amount: '0,7 p.p.',
      period: '2022',
    });
    expect(
      indicatorChange({ ...pct, latest: { period: '2023', value: 13.04 } }, 'pt-PT', {
        pp: 'p.p.',
        quarter,
      })?.direction,
    ).toBe('same');
    expect(
      indicatorChange({ ...pct, previous: null }, 'pt-PT', { pp: 'p.p.', quarter }),
    ).toBeNull();
  });

  it('ano, trimestre (das mensagens) e mês (Intl)', () => {
    expect(formatPeriod('2024', 'year', 'pt-PT', { style: 'long', quarter })).toBe('2024');
    expect(formatPeriod('2024-T2', 'quarter', 'pt-PT', { style: 'short', quarter })).toBe(
      'T2 2024',
    );
    expect(formatPeriod('2024-03', 'month', 'en', { style: 'long', quarter })).toBe('March 2024');
    expect(formatPeriod('2024-03', 'month', 'pt-PT', { style: 'long', quarter })).toBe(
      'março de 2024',
    );
  });
});

describe('formatDate, formatNumber, formatMoney', () => {
  it('datas no fuso de Cabo Verde (meia-noite UTC ainda é o dia anterior na Praia)', () => {
    expect(formatDate('2026-03-01T00:30:00Z', 'en')).toBe('Feb 28, 2026');
    expect(formatDate(null, 'pt-PT')).toBeNull();
  });

  it('data e hora no fuso de Cabo Verde (UTC−1); percentagens sem casas decimais', () => {
    expect(formatDateTime('2026-12-01T19:00:00Z', 'en')).toBe('Dec 1, 2026, 06:00 PM');
    expect(formatDateTime(null, 'pt-PT')).toBeNull();
    expect(formatPercent(2 / 3, 'en')).toBe('67%');
  });

  it('números e valores no idioma de quem lê; sem valor, sem texto', () => {
    expect(formatNumber(1234567, 'en')).toBe('1,234,567');
    // O Intl separa a moeda com um espaço não separável.
    expect(formatMoney('1500000', 'CVE', 'en')).toMatch(/^CVE\s1\.5M$/);
    expect(formatMoney(null, 'CVE', 'pt-PT')).toBeNull();
  });
});

describe('horas dos eventos (2.9), no fuso do evento', () => {
  it('Cabo Verde (UTC−1): campo do painel ↔ UTC', () => {
    expect(zonedInputToIso('2026-12-10T18:00', 'Atlantic/Cape_Verde')).toBe(
      '2026-12-10T19:00:00.000Z',
    );
    expect(isoToZonedInput('2026-12-10T19:00:00.000Z', 'Atlantic/Cape_Verde')).toBe(
      '2026-12-10T18:00',
    );
    expect(zonedInputToIso('', 'Atlantic/Cape_Verde')).toBeNull();
    expect(zonedInputToIso('amanhã', 'Atlantic/Cape_Verde')).toBe('amanhã');
  });

  it('Lisboa com hora de verão (UTC+1 em julho, UTC+0 em dezembro)', () => {
    expect(zonedInputToIso('2026-07-10T18:00', 'Europe/Lisbon')).toBe('2026-07-10T17:00:00.000Z');
    expect(zonedInputToIso('2026-12-10T18:00', 'Europe/Lisbon')).toBe('2026-12-10T18:00:00.000Z');
    expect(isoToZonedInput('2026-07-10T17:00:00.000Z', 'Europe/Lisbon')).toBe('2026-07-10T18:00');
  });

  it('quando e dia do evento na hora local do evento', () => {
    const when = formatEventWhen(
      '2026-12-10T19:00:00.000Z',
      '2026-12-10T21:00:00.000Z',
      'pt-PT',
      'Atlantic/Cape_Verde',
    );
    expect(when).toContain('10 de dezembro de 2026');
    expect(when).toContain('18:00');
    expect(when).toContain('20:00');
    // Perto da meia-noite UTC, o dia é o do fuso do evento.
    expect(formatEventDay('2026-12-11T00:30:00.000Z', 'pt-PT', 'Atlantic/Cape_Verde').day).toBe(
      '10',
    );
    const start = formatEventStart('2026-12-10T19:00:00.000Z', 'pt-PT', 'Atlantic/Cape_Verde');
    expect(start).toContain('10 de dezembro de 2026');
    expect(start).toContain('18:00');
  });
});
