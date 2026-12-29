import type { ConsultationReport } from '@republica/validation';
import { CONSULTATION_QUESTION_KINDS } from '@republica/validation';
import { getTranslations } from 'next-intl/server';

/**
 * Relatório de uma consulta em CSV (entrega 2.7b): resultados por pergunta e comentários.
 * Separador ";" (o que o Excel em português espera) e BOM UTF-8 (acentos corretos).
 * Os comentários são texto de quem respondeu: nenhuma célula começa por um caráter que uma
 * folha de cálculo execute como fórmula.
 */

export interface ReportLabels {
  consultation: string;
  participants: string;
  closedAt: string;
  header: [string, string, string, string, string];
  kinds: Record<string, string>;
  average: string;
  comments: string;
  commentsHeader: [string, string];
}

/** Uma célula: entre aspas quando precisa, e nunca uma fórmula. */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const line = (cells: (string | number)[]) => cells.map(csvCell).join(';');

export function reportCsv(report: ConsultationReport, labels: ReportLabels): string {
  const c = report.consultation;
  const byQuestion = new Map(c.results?.map((r) => [r.questionId, r]));
  const percent = (count: number, total: number) =>
    total > 0 ? `${Math.round((count / total) * 100)}%` : '0%';
  const lines: string[] = [
    line([labels.consultation, c.title]),
    line([labels.participants, c.participants]),
    line([labels.closedAt, c.closesAt ?? '']),
    '',
    line(labels.header),
  ];
  c.questions.forEach((q, i) => {
    const r = byQuestion.get(q.id);
    const total = r?.answered ?? 0;
    const prompt = `${i + 1}. ${q.prompt}`;
    const kind = labels.kinds[q.kind] ?? q.kind;
    if (q.kind === 'text') {
      lines.push(line([prompt, kind, labels.comments, total, '']));
    } else if (q.kind === 'scale') {
      for (const s of r?.scale ?? []) {
        lines.push(line([prompt, kind, s.value, s.count, percent(s.count, total)]));
      }
      lines.push(line([prompt, kind, labels.average, r?.average ?? '', '']));
    } else {
      for (const o of q.options) {
        const count = r?.options.find((x) => x.optionId === o.id)?.count ?? 0;
        lines.push(line([prompt, kind, o.label, count, percent(count, total)]));
      }
    }
  });
  const prompts = new Map(c.questions.map((q, i) => [q.id, `${i + 1}. ${q.prompt}`]));
  if (report.comments.some((group) => group.texts.length > 0)) {
    lines.push('', line(labels.commentsHeader));
    for (const group of report.comments) {
      for (const text of group.texts) lines.push(line([prompts.get(group.questionId) ?? '', text]));
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** Textos do CSV do relatório, no idioma do painel. */
export async function reportLabels(): Promise<ReportLabels> {
  const t = await getTranslations('admin.consultations');
  return {
    consultation: t('csv.consultation'),
    participants: t('csv.participants'),
    closedAt: t('csv.closedAt'),
    header: [t('csv.question'), t('csv.kind'), t('csv.answer'), t('csv.count'), t('csv.percent')],
    kinds: Object.fromEntries(CONSULTATION_QUESTION_KINDS.map((k) => [k, t(`kinds.${k}`)])),
    average: t('csv.average'),
    comments: t('csv.comments'),
    commentsHeader: [t('csv.question'), t('csv.comment')],
  };
}
