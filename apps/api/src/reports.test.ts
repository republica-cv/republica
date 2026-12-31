/**
 * Relatórios em PDF (ADR-018): o conteúdo no idioma de quem lê (sem nomes de doadores,
 * aviso DEMO, ligações com o prefixo do idioma) e o PDF etiquetado que daí sai.
 */
import { getMessages } from '@republica/localization';
import { formatAmount } from '@republica/localization/format';
import type { FinanceSummary, Indicator } from '@republica/validation';
import { describe, expect, it } from 'vitest';
import { financeReport, indicatorReport, reportLocale } from './reports/content.ts';
import { niceTicks, renderPdf, type Block } from './reports/render.ts';

const now = new Date('2026-12-28T12:00:00Z');
const webUrl = 'https://republica.cv';

const summary: FinanceSummary = {
  year: 2026,
  currency: 'CVE',
  years: [2026],
  totals: { revenue: '1834500.00', expense: '1520400.50', donation: '98000.00', contract: '0.00' },
  months: Array.from({ length: 12 }, (_, i) => ({
    month: String(i + 1).padStart(2, '0'),
    revenue: '1000.00',
    expense: '500.00',
    donation: '0.00',
  })),
  byCategory: [{ kind: 'revenue', category: 'membership_fees', total: '1834500.00' }],
  donations: {
    person: { count: 42, total: '61000.00' },
    organization: { count: 3, total: '37000.00' },
    anonymous: { count: 0, total: '0.00' },
  },
  suppliers: [{ name: '[DEMO] Gráfica Atlântico, Lda.', total: '520000.00', count: 4 }],
};

const values = Array.from({ length: 6 }, (_, i) => ({
  period: `2024-T${(i % 4) + 1}`.replace('2024', String(2024 + Math.floor(i / 4))),
  value: 10 + i * 0.5,
  note: i === 5 ? 'Provisório' : null,
}));
const indicator: Indicator = {
  id: '00000000-0000-4000-8000-000000000000',
  slug: 'desemprego',
  theme: 'employment',
  title: '[DEMO] Taxa de desemprego',
  description: null,
  unit: '%',
  decimals: 1,
  frequency: 'quarter',
  source: { name: '[DEMO] Fonte fictícia', url: 'https://example.org/dados' },
  methodology: '[DEMO] Inquérito trimestral.',
  latest: values.at(-1) ?? null,
  previous: values.at(-2) ?? null,
  valuesCount: values.length,
  values,
  updatedAt: '2026-12-20T10:00:00.000Z',
  publishedAt: '2026-12-20T10:00:00.000Z',
  isDemo: true,
};

const texts = (blocks: Block[]) =>
  blocks.flatMap((b) =>
    b.type === 'table'
      ? [...b.columns.map((c) => c.header), ...b.rows.flat()]
      : b.type === 'summary'
        ? b.items.flatMap((i) => [i.label, i.value, i.detail ?? ''])
        : b.type === 'lineChart'
          ? [b.alt]
          : [b.text],
  );

describe('reportLocale', () => {
  it('só os nossos idiomas; um automático cai no português; sem pedido, segue o navegador', () => {
    expect(reportLocale('en')).toBe('en');
    expect(reportLocale('fr')).toBe('pt-PT');
    expect(reportLocale(undefined, 'en-GB,en;q=0.9')).toBe('en');
    expect(reportLocale(undefined, undefined)).toBe('pt-PT');
  });
});

describe('niceTicks', () => {
  it('passos redondos que cobrem os valores, nunca mais finos do que as casas decimais', () => {
    expect(niceTicks(8, 11.85, 1)).toEqual({ ticks: [8, 9, 10, 11, 12], digits: 0 });
    expect(niceTicks(0, 2, 0)).toEqual({ ticks: [0, 1, 2], digits: 0 });
    expect(niceTicks(0, 2, 1)).toEqual({ ticks: [0, 0.5, 1, 1.5, 2], digits: 1 });
    // Um só valor: um intervalo à volta dele.
    expect(niceTicks(5, 5, 0)).toEqual({ ticks: [4, 5, 6], digits: 0 });
  });
});

const libertario = { slug: 'libertario', name: 'Movimento Libertário' };

describe('relatório da Transparência', () => {
  it('as secções da página, montantes exatos e doações só por tipo de doador', () => {
    const r = financeReport(summary, {
      locale: 'pt-PT',
      webUrl,
      now,
      demo: false,
      organization: libertario,
    });
    expect(r.title).toBe('Contas de 2026');
    // Documento formal: a marca, o tipo de documento e os dados do documento.
    expect(r.brand).toEqual({ name: 'REPÚBLICA', tagline: 'Participar é mais fácil aqui' });
    expect(r.documentType).toBe('Relatório de Transparência');
    expect(r.site).toBe('republica.cv');
    expect(r.meta.map((m) => m.value)).toEqual([
      'Movimento Libertário',
      '1 de janeiro a 31 de dezembro de 2026',
      'Escudo cabo-verdiano (CVE)',
      '28/12/2026',
    ]);
    const all = texts(r.blocks);
    expect(all).toContain(formatAmount('1834500.00', 'pt-PT'));
    expect(all).toEqual(
      expect.arrayContaining(['Particular', 'Empresa ou instituição', 'Anónimo', '42']),
    );
    expect(all).toContain('[DEMO] Gráfica Atlântico, Lda.');
    // Sem despesas por categoria: diz que não há, em vez de uma tabela vazia.
    expect(all).toContain('Despesas por categoria');
    expect(all).toContain(getMessages('pt-PT').transparency.noEntries);
    expect(r.blocks.some((b) => b.type === 'notice')).toBe(false);
    expect(r.page(1, 2)).toBe('Página 1 de 2');
  });

  it('DEMO fora da produção; em inglês, as ligações levam /en', () => {
    const r = financeReport(summary, {
      locale: 'en',
      webUrl,
      now,
      demo: true,
      organization: libertario,
    });
    expect(r.blocks.find((b) => b.type === 'notice')).toMatchObject({ type: 'notice' });
    const links = r.blocks.flatMap((b) => (b.type === 'paragraph' && b.link ? [b.link] : []));
    expect(links).toEqual([
      'https://republica.cv/en/organizacoes/libertario/transparencia/entradas?ano=2026',
      'https://republica.cv/en/organizacoes/libertario/transparencia?ano=2026',
    ]);
  });

  it('as contas da plataforma dizem que são dela e ligam à página «Sobre» (3B.9a)', () => {
    const r = financeReport(summary, {
      locale: 'pt-PT',
      webUrl,
      now,
      demo: false,
      organization: null,
    });
    expect(r.meta[0]).toEqual({ label: 'Entidade', value: 'Plataforma REPÚBLICA' });
    const links = r.blocks.flatMap((b) => (b.type === 'paragraph' && b.link ? [b.link] : []));
    expect(links).toEqual(['https://republica.cv/sobre']);
  });
});

describe('relatório de um indicador', () => {
  it('valor mais recente, gráfico com texto alternativo e todos os valores do mais recente', () => {
    const r = indicatorReport(indicator, { locale: 'pt-PT', webUrl, now });
    expect(r.title).toBe('[DEMO] Taxa de desemprego');
    expect(r.documentType).toBe('Ficha de indicador · Observatório');
    expect(r.meta.map((m) => m.label)).toEqual([
      'Tema',
      'Unidade',
      'Periodicidade',
      'Atualizado em',
      'Emitido em',
    ]);
    expect(r.blocks[0]).toMatchObject({ type: 'notice' });
    expect(r.blocks[1]).toMatchObject({
      type: 'summary',
      items: [{ label: 'Valor mais recente, 2.º trimestre de 2025', value: '12,5%' }],
    });
    const chart = r.blocks.find((b) => b.type === 'lineChart');
    expect(chart?.type === 'lineChart' && chart.alt).toContain('6 valores');
    expect(chart?.type === 'lineChart' && chart.format(12, 0)).toBe('12%');
    const table = r.blocks.find((b) => b.type === 'table');
    expect(table?.type === 'table' && table.rows[0]).toEqual([
      '2.º trimestre de 2025',
      '12,5%',
      'Provisório',
    ]);
    const last = r.blocks.at(-1);
    expect(last?.type === 'paragraph' && last.link).toBe('https://republica.cv/dados/desemprego');
  });
});

describe('renderPdf', () => {
  it('PDF 1.7 etiquetado (PDF/UA), com o idioma e várias páginas quando é preciso', async () => {
    const long: Indicator = {
      ...indicator,
      frequency: 'month',
      values: Array.from({ length: 120 }, (_, i) => ({
        period: `${2015 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
        value: 8 + (i % 7),
        note: null,
      })),
    };
    const pdf = await renderPdf(indicatorReport(long, { locale: 'en', webUrl, now }));
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.7')).toBe(true);
    expect(text).toContain('/StructTreeRoot');
    expect(text).toContain('/Marked true');
    expect(text).toContain('/Lang (en)');
    expect(text).toContain('pdfuaid:part');
    expect(text.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(2);
  });

  it('um indicador sem valores não tem gráfico, e o PDF sai na mesma', async () => {
    const empty = { ...indicator, values: [], latest: null, previous: null, valuesCount: 0 };
    const report = indicatorReport(empty, { locale: 'pt-PT', webUrl, now });
    expect(report.blocks.some((b) => b.type === 'lineChart' || b.type === 'summary')).toBe(false);
    expect((await renderPdf(report)).subarray(0, 8).toString()).toBe('%PDF-1.7');
  });
});
