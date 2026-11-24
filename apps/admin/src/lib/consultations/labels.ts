import 'server-only';
import { CONSULTATION_QUESTION_KINDS } from '@republica/validation';
import { getTranslations } from 'next-intl/server';
import type { ReportLabels } from './report';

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
