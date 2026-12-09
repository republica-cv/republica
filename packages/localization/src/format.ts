/**
 * Formatação no idioma de quem lê, sempre com Intl (nunca à mão — docs/localization.md).
 * Sem dependências: segura para servidor, navegador e apps nativas
 * (`@republica/localization/format`).
 */

/** Data curta ("12 out. 2026"), no fuso de Cabo Verde. */
export function formatDate(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Atlantic/Cape_Verde',
  }).format(new Date(iso));
}

/** Data e hora ("12 out. 2026, 18:00"), no fuso de Cabo Verde. */
export function formatDateTime(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Atlantic/Cape_Verde',
  }).format(new Date(iso));
}

/** Percentagem sem casas decimais ("42 %" ou "42%", conforme o idioma). */
export function formatPercent(ratio: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    ratio,
  );
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** Valor monetário compacto ("1,2 M CVE"); null quando não há valor. */
export function formatMoney(value: string | null, currency: string, locale: string): string | null {
  if (value === null) return null;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value));
}

/**
 * Tamanho de um ficheiro, no idioma de quem lê (Intl, unidades localizadas):
 * menos de 1 MB em kB (mínimo 1 kB), a partir daí em MB com uma casa decimal.
 */
export function formatFileSize(bytes: number, locale: string): string {
  const kb = bytes / 1024;
  if (kb < 1024) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'kilobyte',
      maximumFractionDigits: 0,
    }).format(Math.max(1, Math.round(kb)));
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  }).format(kb / 1024);
}

// ───────────── Eventos (2.9): horas no fuso do evento ─────────────

/** Diferença (ms) entre a hora local de um fuso e UTC, num dado instante. */
function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * "2026-12-10T18:00" na hora local de um fuso → ISO em UTC (com hora de verão, se houver).
 * Vazio → null; formato inválido → o próprio texto (a validação diz o que está mal).
 */
export function zonedInputToIso(value: string, timeZone: string): string | null {
  if (value === '') return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const naive = Date.parse(`${value}:00Z`);
  if (Number.isNaN(naive)) return value;
  let utc = naive - zoneOffsetMs(new Date(naive), timeZone);
  // Segunda volta: perto da mudança de hora, o desvio certo é o do instante já corrigido.
  utc = naive - zoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc).toISOString();
}

/** ISO → valor de um campo datetime-local na hora local do fuso. */
export function isoToZonedInput(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() + zoneOffsetMs(date, timeZone)).toISOString().slice(0, 16);
}

/**
 * Quando é um evento, na hora local do evento e com o fuso indicado
 * ("quinta-feira, 10 de dezembro de 2026, 18:00–20:00 GMT-1").
 */
export function formatEventWhen(
  startsAt: string,
  endsAt: string,
  locale: string,
  timeZone: string,
): string {
  const format = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  });
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  // Nem todos os motores têm formatRange (ex.: algumas versões do Hermes).
  return typeof format.formatRange === 'function'
    ? format.formatRange(start, end)
    : `${format.format(start)} – ${format.format(end)}`;
}

/**
 * Quando começa um evento, na hora local do evento e com o fuso ("10 de dezembro de 2026,
 * 18:00 GMT-1"): para listas curtas sem a hora de fim (ex.: um núcleo local, 3.3).
 */
export function formatEventStart(startsAt: string, locale: string, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(startsAt));
}

/** Dia e mês abreviado de um evento, no seu fuso (para o selo da data na lista). */
export function formatEventDay(
  iso: string,
  locale: string,
  timeZone: string,
): { day: string; month: string } {
  const date = new Date(iso);
  return {
    day: new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone }).format(date),
    month: new Intl.DateTimeFormat(locale, { month: 'short', timeZone }).format(date),
  };
}

/**
 * Valor de um indicador do Observatório (3.1) com as casas decimais do indicador e a
 * unidade ("12,1%", "61 000 hóspedes"). A unidade é a da fonte, escrita pela equipa.
 */
export function formatIndicatorValue(
  value: number,
  decimals: number,
  unit: string,
  locale: string,
): string {
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return unit === '%' ? `${number}%` : `${number} ${unit}`;
}

/**
 * Período de um valor (`2024`, `2024-T2`, `2024-03`) no idioma de quem lê. O nome do
 * trimestre vem das mensagens (o Intl não tem trimestres); os meses vêm do Intl.
 */
export function formatPeriod(
  period: string,
  frequency: 'year' | 'quarter' | 'month',
  locale: string,
  options: { style: 'long' | 'short'; quarter: (quarter: number, year: number) => string },
): string {
  const quarter = /^(\d{4})-T([1-4])$/.exec(period);
  if (frequency === 'quarter' && quarter) {
    return options.quarter(Number(quarter[2]), Number(quarter[1]));
  }
  const month = /^(\d{4})-(\d{2})$/.exec(period);
  if (frequency === 'month' && month) {
    return new Intl.DateTimeFormat(locale, {
      month: options.style === 'long' ? 'long' : 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(Number(month[1]), Number(month[2]) - 1, 1)));
  }
  return period;
}

/**
 * Variação face ao valor anterior de um indicador, sem juízo (subir não é bom nem mau em
 * si: depende do indicador). Numa percentagem, a diferença é em pontos percentuais.
 */
export function indicatorChange(
  i: {
    latest: { period: string; value: number } | null;
    previous: { period: string; value: number } | null;
    decimals: number;
    unit: string;
    frequency: 'year' | 'quarter' | 'month';
  },
  locale: string,
  options: { pp: string; quarter: (quarter: number, year: number) => string },
): { direction: 'up' | 'down' | 'same'; amount: string; period: string } | null {
  if (!i.latest || !i.previous) return null;
  const rounded = Number((i.latest.value - i.previous.value).toFixed(i.decimals));
  return {
    direction: rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'same',
    amount: formatIndicatorValue(
      Math.abs(rounded),
      i.decimals,
      i.unit === '%' ? options.pp : i.unit,
      locale,
    ),
    period: formatPeriod(i.previous.period, i.frequency, locale, {
      style: 'long',
      quarter: options.quarter,
    }),
  };
}

/** Montante exato em escudos ("1500,50 CVE"), da string decimal da API ("1500.50"). */
export function formatAmount(value: string, locale: string, currency = 'CVE'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}
