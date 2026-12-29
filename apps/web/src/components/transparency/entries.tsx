import { formatAmount, formatDate } from '@republica/localization/format';
import type { FinanceEntry } from '@republica/validation';
import { Ban, FileText } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { webPath } from '@republica/deep-links';

/** Quem pagou ou recebeu: organizações com nome; doadores e pessoas singulares nunca. */
export async function counterpartyLabel(e: FinanceEntry) {
  const t = await getTranslations('transparency.counterparty');
  if (e.kind === 'donation') {
    return e.counterparty.kind === 'organization' ? t('donorOrganization') : t('donorPerson');
  }
  if (e.counterparty.kind === 'organization') return e.counterparty.name ?? t('organization');
  if (e.counterparty.kind === 'person') return t('person');
  return t('none');
}

/**
 * Entradas da Transparência (entrega 3.2b): data, tipo e categoria, quem, descrição,
 * valor, documento de suporte e, nas anuladas, o motivo. Lista (não tabela): lê-se bem no
 * telemóvel e nos leitores de ecrã.
 */
export async function EntryList({
  entries,
  locale,
  label,
}: {
  entries: FinanceEntry[];
  locale: string;
  label: string;
}) {
  const t = await getTranslations('transparency');
  return (
    <ul aria-label={label} className="divide-y divide-line rounded-lg border border-line bg-card">
      {await Promise.all(
        entries.map(async (e) => {
          const voided = e.status === 'voided';
          return (
            <li key={e.id} className="flex flex-col gap-2 p-4 tablet:flex-row tablet:gap-6">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-x-2 text-caption text-fg-muted">
                  <time dateTime={e.date}>{formatDate(`${e.date}T12:00:00Z`, locale)}</time>
                  <span aria-hidden>·</span>
                  <span className="font-semibold">{t(`kind.${e.kind}`)}</span>
                  {e.category && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{t(`categories.${e.category}`)}</span>
                    </>
                  )}
                </p>
                <p
                  className={voided ? 'text-body text-fg-muted line-through' : 'text-body text-fg'}
                >
                  {e.description}
                </p>
                <p className="text-body-sm text-fg-muted">
                  {t('who')}: {await counterpartyLabel(e)}
                </p>
                {e.document && (
                  <Link
                    href={webPath({ kind: 'document', slug: e.document.slug })}
                    className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
                  >
                    <FileText aria-hidden className="size-4" />
                    {t('document')}: {e.document.title}
                  </Link>
                )}
                {voided && (
                  <p className="inline-flex items-center gap-1 text-body-sm text-negative">
                    <Ban aria-hidden className="size-4 shrink-0" />
                    {t('voidedReason', { reason: e.voidReason ?? '' })}
                  </p>
                )}
              </div>
              <p
                className={
                  voided
                    ? 'text-body font-semibold text-fg-muted tabular-nums line-through tablet:text-right'
                    : 'text-body font-semibold text-fg tabular-nums tablet:text-right'
                }
              >
                {formatAmount(e.amount, locale)}
              </p>
            </li>
          );
        }),
      )}
    </ul>
  );
}
