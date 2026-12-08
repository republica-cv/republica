import { INDICATOR_NOTE_MAX, parsePeriod, type IndicatorFrequency } from './indicators';

/**
 * Valores de um indicador colados no painel (entrega 3.1c): uma linha por período, como
 * sai de uma folha de cálculo (colunas separadas por tabulação ou `;`), ou o CSV que o
 * Observatório exporta (`indicator,period,value,…`). Decimais com vírgula ou ponto.
 */

export const INDICATOR_IMPORT_ISSUES = ['columns', 'period', 'value', 'duplicate', 'note'] as const;
export type IndicatorImportIssue = (typeof INDICATOR_IMPORT_ISSUES)[number];

export interface ParsedIndicatorValues {
  values: { period: string; value: number; note?: string }[];
  /** Linha (a contar de 1, como no editor) e o problema. */
  errors: { line: number; issue: IndicatorImportIssue }[];
}

const EXPORT_HEADER = 'indicator,period,value';

/** "1 234,5", "1.234,5", "1234.5", "-0,7" → número; null se não for um número. */
export function parseDecimal(raw: string): number | null {
  // \s inclui os espaços de milhares do Intl (U+00A0 e U+202F).
  let v = raw.replace(/\s/g, '');
  if (v.includes(',') && v.includes('.')) v = v.replace(/\./g, '').replace(',', '.');
  else v = v.replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Campos de uma linha do CSV exportado (aspas duplas, como no RFC 4180). */
function csvFields(line: string): string[] {
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(field);
      field = '';
    } else field += c;
  }
  out.push(field);
  return out;
}

export function parseIndicatorValues(
  text: string,
  frequency: IndicatorFrequency,
): ParsedIndicatorValues {
  const lines = text.split(/\r?\n/);
  const exported = lines[0]?.trim().toLowerCase().startsWith(EXPORT_HEADER) ?? false;
  const values: ParsedIndicatorValues['values'] = [];
  const errors: ParsedIndicatorValues['errors'] = [];
  const seen = new Set<string>();

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (line === '' || (exported && index === 0)) return;
    const n = index + 1;
    let period: string;
    let value: string;
    let note: string;
    if (exported) {
      // indicator,period,value,unit,source,source_url,note
      const f = csvFields(line);
      if (f.length < 3) return void errors.push({ line: n, issue: 'columns' });
      [period, value, note] = [f[1] ?? '', f[2] ?? '', f[6] ?? ''];
    } else {
      const f = line.split(line.includes('\t') ? '\t' : ';');
      if (f.length < 2) return void errors.push({ line: n, issue: 'columns' });
      [period, value, note] = [f[0] ?? '', f[1] ?? '', f.slice(2).join(';')];
    }
    period = period.trim();
    note = note.trim();
    const number = parseDecimal(value);
    if (!parsePeriod(period, frequency)) return void errors.push({ line: n, issue: 'period' });
    if (number === null) return void errors.push({ line: n, issue: 'value' });
    if (note.length > INDICATOR_NOTE_MAX) return void errors.push({ line: n, issue: 'note' });
    if (seen.has(period)) return void errors.push({ line: n, issue: 'duplicate' });
    seen.add(period);
    values.push({ period, value: number, ...(note && { note }) });
  });
  return { values, errors };
}

/** O contrário, para preencher o editor: uma linha por período, `;` e vírgula decimal. */
export function indicatorValuesText(
  values: readonly { period: string; value: number; note?: string | null | undefined }[],
): string {
  return values
    .map((v) =>
      [v.period, String(v.value).replace('.', ','), v.note ?? '']
        .filter((x, i) => i < 2 || x)
        .join(';'),
    )
    .join('\n');
}
