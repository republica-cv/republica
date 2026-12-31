import { sectionPath } from '@republica/deep-links';
import {
  DEFAULT_LOCALE,
  getMessages,
  isUiLocale,
  type Messages,
  type UiLocale,
} from '@republica/localization';
import {
  formatAmount,
  formatDate,
  formatIndicatorValue,
  formatNumber,
  formatPeriod,
  indicatorChange,
} from '@republica/localization/format';
import {
  FINANCE_CURRENCY,
  FINANCE_KINDS,
  type FinanceSummary,
  type Indicator,
} from '@republica/validation';
import { IntlMessageFormat } from 'intl-messageformat';
import { messageLocale } from '../lib/messages.ts';
import type { Block, Report } from './render.ts';

/**
 * Conteúdo dos relatórios em PDF (ADR-018): o que a página pública mostra, escrito no
 * idioma de quem lê, com os textos de @republica/localization. Separado do desenho para
 * se poder testar sem abrir o PDF.
 */

/**
 * Só os idiomas com tradução nossa; um idioma automático (`fr`…) cai no português (um
 * documento para guardar não leva tradução automática). Sem `locale`, segue o navegador.
 */
export function reportLocale(requested: string | undefined, acceptLanguage?: string): UiLocale {
  if (requested) return isUiLocale(requested) ? requested : DEFAULT_LOCALE;
  return messageLocale(acceptLanguage);
}

/** As chaves (com pontos) das mensagens que os relatórios usam. */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
type ReportKey = Leaves<Pick<Messages, 'meta' | 'reports' | 'transparency' | 'observatory'>>;

/**
 * Mensagens ICU (plurais e seleções, como no site) com o `intl-messageformat`, o motor
 * que o `use-intl` usa por baixo. O `use-intl` importa o React, que a imagem da API não tem.
 */
function translator(locale: UiLocale) {
  const messages = getMessages(locale);
  const cache = new Map<string, IntlMessageFormat>();
  return (key: ReportKey, values?: Record<string, string | number>): string => {
    let format = cache.get(key);
    if (!format) {
      const text = key
        .split('.')
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages);
      format = new IntlMessageFormat(String(text), locale);
      cache.set(key, format);
    }
    return String(format.format(values));
  };
}

/** Endereço da página no site, com o prefixo do idioma (`/en/…`; o português não tem). */
const pageUrl = (webUrl: string, locale: UiLocale, path: string) =>
  `${webUrl}${locale === DEFAULT_LOCALE ? '' : `/${locale}`}${path}`;

interface Context {
  locale: UiLocale;
  webUrl: string;
  now: Date;
}

type T = ReturnType<typeof translator>;

/** O que é comum aos dois relatórios: a marca, o site e o rodapé. */
const common = (t: T, ctx: Context) => ({
  locale: ctx.locale,
  brand: { name: t('reports.brand'), tagline: t('meta.tagline') },
  site: new URL(ctx.webUrl).host,
  page: (page: number, pages: number) => t('reports.page', { page, pages }),
});

const issued = (t: T, ctx: Context) => ({
  label: t('reports.issued'),
  value: formatDate(ctx.now.toISOString(), ctx.locale) ?? '',
});

/** «Sobre este documento»: de onde vêm os dados e a ligação para a versão em linha. */
function about(t: T, url: string, before: Block[] = []): Block[] {
  return [
    { type: 'heading', text: t('reports.about') },
    ...before,
    { type: 'paragraph', text: t('reports.notice', { url }), muted: true, link: url },
  ];
}

// ───────────────────────── Transparência ─────────────────────────

/**
 * O relatório das contas de um dono (3B.9a): uma organização, com a página dela no site, ou a
 * plataforma REPÚBLICA (sem organização).
 */
export function financeReport(
  s: FinanceSummary,
  ctx: Context & { demo: boolean; organization: { slug: string; name: string } | null },
): Report {
  const t = translator(ctx.locale);
  const { locale } = ctx;
  const amount = (v: string) => formatAmount(v, locale, FINANCE_CURRENCY);
  const twoDecimals = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const monthName = (m: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(s.year, Number(m) - 1, 1)),
    );
  const year = s.year;

  const blocks: Block[] = [];
  if (ctx.demo) blocks.push({ type: 'notice', text: t('transparency.demo') });

  blocks.push(
    { type: 'heading', text: t('reports.finance.summary') },
    {
      type: 'summary',
      items: FINANCE_KINDS.map((k) => ({
        label: t(`transparency.kinds.${k}`),
        value: amount(s.totals[k]),
      })),
    },
    { type: 'paragraph', text: t('transparency.privacy'), muted: true },
  );

  for (const kind of ['revenue', 'expense'] as const) {
    const label = t(`transparency.kinds.${kind}`);
    const rows = s.byCategory.filter((c) => c.kind === kind);
    blocks.push({ type: 'heading', text: t('transparency.byCategory', { kind: label }) });
    if (rows.length === 0) {
      blocks.push({ type: 'paragraph', text: t('transparency.noEntries'), muted: true });
      continue;
    }
    blocks.push({
      type: 'table',
      columns: [
        { header: t('reports.finance.category'), width: 0.45 },
        { header: t('reports.finance.total'), width: 0.55, align: 'right' },
      ],
      rows: rows.map((c) => [t(`transparency.categories.${c.category}`), amount(c.total)]),
      bars: rows.map((c) => Number(c.total)),
    });
  }

  // Doações por tipo de doador: nunca nomes (também não chegam ao resumo).
  blocks.push(
    { type: 'heading', text: t('transparency.donations') },
    {
      type: 'table',
      columns: [
        { header: t('reports.finance.donor'), width: 0.45 },
        { header: t('transparency.kinds.donation'), width: 0.2, align: 'right' },
        { header: t('reports.finance.total'), width: 0.35, align: 'right' },
      ],
      rows: (['person', 'organization', 'anonymous'] as const).map((who) => [
        t(
          who === 'person'
            ? 'transparency.counterparty.donorPerson'
            : who === 'organization'
              ? 'transparency.counterparty.donorOrganization'
              : 'transparency.counterparty.donorAnonymous',
        ),
        formatNumber(s.donations[who].count, locale),
        amount(s.donations[who].total),
      ]),
    },
  );

  blocks.push({ type: 'heading', text: t('transparency.suppliers') });
  if (s.suppliers.length === 0) {
    blocks.push({ type: 'paragraph', text: t('transparency.noEntries'), muted: true });
  } else {
    blocks.push({
      type: 'table',
      columns: [
        { header: t('reports.finance.organization'), width: 0.45 },
        { header: t('reports.finance.count'), width: 0.15, align: 'right' },
        { header: t('reports.finance.total'), width: 0.4, align: 'right' },
      ],
      rows: s.suppliers.map((o) => [o.name, formatNumber(o.count, locale), amount(o.total)]),
      bars: s.suppliers.map((o) => Number(o.total)),
    });
  }

  const monthlyKinds = ['revenue', 'expense', 'donation'] as const;
  blocks.push(
    { type: 'heading', text: t('transparency.monthly') },
    {
      type: 'table',
      columns: [
        { header: t('transparency.month'), width: 0.28 },
        ...monthlyKinds.map((k) => ({
          header: `${t(`transparency.kinds.${k}`)} (${FINANCE_CURRENCY})`,
          width: 0.24,
          align: 'right' as const,
        })),
      ],
      rows: s.months.map((m) => [
        monthName(m.month),
        ...monthlyKinds.map((k) => twoDecimals.format(Number(m[k]))),
      ]),
    },
  );

  // A página das contas no site: a da organização; as da plataforma ainda não têm página.
  const { organization } = ctx;
  if (organization) {
    const page = sectionPath('transparency', organization.slug);
    const entries = pageUrl(ctx.webUrl, locale, `${page}/entradas?ano=${year}`);
    blocks.push(
      ...about(t, pageUrl(ctx.webUrl, locale, `${page}?ano=${year}`), [
        {
          type: 'paragraph',
          text: t('reports.finance.entries', { year, url: entries }),
          muted: true,
          link: entries,
        },
      ]),
    );
  } else {
    blocks.push(...about(t, pageUrl(ctx.webUrl, locale, '/sobre')));
  }

  return {
    ...common(t, ctx),
    title: t('reports.finance.title', { year }),
    subtitle: t('reports.finance.subtitle'),
    documentType: t('reports.finance.type'),
    meta: [
      {
        label: t('reports.finance.owner'),
        value: organization?.name ?? t('reports.finance.platform'),
      },
      { label: t('reports.finance.period'), value: t('reports.finance.periodValue', { year }) },
      { label: t('reports.finance.currency'), value: t('reports.finance.currencyValue') },
      issued(t, ctx),
    ],
    blocks,
  };
}

// ───────────────────────── Observatório ─────────────────────────

export function indicatorReport(i: Indicator, ctx: Context): Report {
  const t = translator(ctx.locale);
  const { locale } = ctx;
  const quarter = (style: 'long' | 'short') => (q: number, year: number) =>
    t(`observatory.quarter.${style}`, { quarter: q, year });
  const period = (p: string, style: 'long' | 'short' = 'long') =>
    formatPeriod(p, i.frequency, locale, { style, quarter: quarter(style) });
  const value = (v: number) => formatIndicatorValue(v, i.decimals, i.unit, locale);

  const blocks: Block[] = [];
  if (i.isDemo) blocks.push({ type: 'notice', text: t('observatory.demo') });

  if (i.latest) {
    const change = indicatorChange(i, locale, {
      pp: t('observatory.pp'),
      quarter: quarter('long'),
    });
    blocks.push({
      type: 'summary',
      items: [
        {
          label: t('observatory.latest', { period: period(i.latest.period) }),
          value: value(i.latest.value),
          ...(change && { detail: t('observatory.change', change) }),
        },
      ],
    });
  }

  const first = i.values[0];
  const last = i.values.at(-1);
  if (first && last) {
    blocks.push({
      type: 'lineChart',
      alt: t('reports.indicator.chartAlt', {
        title: i.title,
        count: i.values.length,
        from: period(first.period),
        to: period(last.period),
      }),
      points: i.values.map((v) => ({ label: period(v.period, 'short'), value: v.value })),
      decimals: i.decimals,
      format: (v, digits) => {
        const n = new Intl.NumberFormat(locale, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(v);
        return i.unit === '%' ? `${n}%` : n;
      },
    });
  }

  blocks.push(
    { type: 'heading', text: t('observatory.source') },
    { type: 'paragraph', text: i.source.name },
    { type: 'paragraph', text: i.source.url, muted: true, link: i.source.url },
    { type: 'heading', text: t('observatory.methodology') },
    { type: 'paragraph', text: i.methodology },
    { type: 'heading', text: t('reports.indicator.values') },
    {
      type: 'table',
      columns: [
        { header: t('observatory.table.period'), width: 0.3 },
        { header: t('observatory.table.value'), width: 0.3, align: 'right' },
        { header: t('observatory.table.note'), width: 0.4 },
      ],
      // Do mais recente para o mais antigo, como no site.
      rows: [...i.values].reverse().map((v) => [period(v.period), value(v.value), v.note ?? '']),
    },
    ...about(t, pageUrl(ctx.webUrl, locale, `/dados/${encodeURIComponent(i.slug)}`)),
  );

  return {
    ...common(t, ctx),
    title: i.title,
    ...(i.description && { subtitle: i.description }),
    documentType: `${t('reports.indicator.type')} · ${t('observatory.title')}`,
    meta: [
      { label: t('reports.indicator.theme'), value: t(`observatory.themes.${i.theme}`) },
      { label: t('reports.indicator.unit'), value: i.unit },
      { label: t('reports.indicator.frequency'), value: t(`observatory.frequency.${i.frequency}`) },
      { label: t('reports.indicator.updated'), value: formatDate(i.updatedAt, locale) ?? '' },
      issued(t, ctx),
    ],
    blocks,
  };
}
