import { ApiClientError } from '@republica/api-client';
import { formatNumber, formatPercent } from '@republica/localization/format';
import { buttonVariants, ErrorState } from '@republica/ui';
import type { ConsultationReport } from '@republica/validation';
import { ArrowLeft, Download } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.consultations');
  return { title: t('report') };
}

const LOCALE = 'pt-PT';

/**
 * Relatório de uma consulta fechada (entrega 2.7b): resultados por pergunta e os
 * comentários anónimos, sem ordem temporal. Abrir o relatório fica na auditoria (API).
 */
export default async function ReportPage({ params }: PageProps<'/consultas/[id]/relatorio'>) {
  const { id } = await params;
  const t = await getTranslations('admin.consultations');
  const tc = await getTranslations('consultations');
  const te = await getTranslations('admin.editor');
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'consultations');
  let report: ConsultationReport | null = null;
  let failure: 'forbidden' | 'not_closed' | 'unavailable' | null = allowed ? null : 'forbidden';
  if (allowed) {
    try {
      report = await (await authedApi()).admin.consultations.report(id);
    } catch (e) {
      failure =
        e instanceof ApiClientError && e.details[0]?.issue === 'not_closed'
          ? 'not_closed'
          : 'unavailable';
    }
  }
  const back = (
    <Link
      href={`/consultas/${id}`}
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {te('back')}
    </Link>
  );

  if (!report) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('report')}</h1>
        <ErrorState
          message={
            failure === 'not_closed'
              ? t('errors.not_closed')
              : te(`errors.${failure === 'forbidden' ? 'forbidden' : 'unavailable'}`)
          }
        />
      </div>
    );
  }
  const r = report;
  const c = r.consultation;
  const byQuestion = new Map(c.results?.map((x) => [x.questionId, x]));
  const commentsOf = new Map(r.comments.map((g) => [g.questionId, g.texts]));

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      {back}
      <header className="flex flex-col gap-2">
        <h1 className="font-editorial text-h2 text-fg">
          {t('report')}: {c.title}
        </h1>
        <p className="text-body text-fg-muted">{t('reportIntro')}</p>
        <p className="text-body-sm text-fg">{tc('participants', { count: c.participants })}</p>
        <div>
          <a
            href={`/consultas/${c.id}/relatorio.csv`}
            download
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Download aria-hidden />
            {t('downloadCsv')}
          </a>
        </div>
      </header>

      <ol className="flex flex-col gap-6">
        {c.questions.map((q, i) => {
          const res = byQuestion.get(q.id);
          const total = res?.answered ?? 0;
          const rows =
            q.kind === 'scale'
              ? (res?.scale ?? []).map((s) => ({
                  key: String(s.value),
                  label: String(s.value),
                  count: s.count,
                }))
              : q.options.map((o) => ({
                  key: o.id,
                  label: o.label,
                  count: res?.options.find((x) => x.optionId === o.id)?.count ?? 0,
                }));
          const texts = commentsOf.get(q.id) ?? [];
          return (
            <li key={q.id}>
              <section
                aria-labelledby={`pergunta-${q.id}`}
                className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
              >
                <h2 id={`pergunta-${q.id}`} className="font-heading text-h5 text-fg">
                  {i + 1}. {q.prompt}
                </h2>
                <p className="text-caption text-fg-muted">{t(`kinds.${q.kind}`)}</p>
                {q.kind === 'text' ? (
                  texts.length === 0 ? (
                    <p className="text-body-sm text-fg-muted">{t('noComments')}</p>
                  ) : (
                    <ul
                      aria-label={t('commentsTitle', { prompt: q.prompt })}
                      className="flex flex-col gap-2"
                    >
                      {texts.map((text, j) => (
                        <li
                          key={j}
                          className="rounded-md bg-canvas-subtle p-3 text-body-sm whitespace-pre-line text-fg"
                        >
                          {text}
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <table className="w-full text-left text-body-sm">
                    <thead className="text-fg-muted">
                      <tr>
                        <th scope="col" className="py-1 font-semibold">
                          {t('csv.answer')}
                        </th>
                        <th scope="col" className="py-1 text-right font-semibold">
                          {t('csv.count')}
                        </th>
                        <th scope="col" className="py-1 text-right font-semibold">
                          {t('csv.percent')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-fg">
                      {rows.map((row) => (
                        <tr key={row.key}>
                          <th scope="row" className="py-1 font-normal">
                            {row.label}
                          </th>
                          <td className="py-1 text-right">{formatNumber(row.count, LOCALE)}</td>
                          <td className="py-1 text-right">
                            {formatPercent(total > 0 ? row.count / total : 0, LOCALE)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {q.kind === 'scale' && res?.average !== null && res?.average !== undefined && (
                  <p className="text-body-sm text-fg">
                    {tc('average', { value: formatNumber(res.average, LOCALE) })}
                  </p>
                )}
                {q.kind === 'multiple_choice' && (
                  <p className="text-caption text-fg-muted">
                    {tc('multipleNote', { count: q.maxChoices })}
                  </p>
                )}
              </section>
            </li>
          );
        })}
      </ol>
      <p className="text-caption text-fg-muted">{tc('indicative')}</p>
    </div>
  );
}
