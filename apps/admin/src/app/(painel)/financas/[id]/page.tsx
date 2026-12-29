import { formatAmount, formatDate } from '@republica/localization/format';
import { Button, ErrorState, FormMessage } from '@republica/ui';
import { FINANCE_VOID_REASON_MAX } from '@republica/validation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FinanceForm } from '@republica/management/components/finance-form';
import { FinanceStatusBadge } from '@republica/management/components/finance-status';
import { canSee } from '@/lib/access';
import { authedApi, getMe } from '@/lib/auth/server';
import { loadOr404 } from '@/lib/cms/load';
import { config } from '@/lib/config';
import { financeCommandAction } from '@/lib/finance/actions';
import { loadPublishedDocuments } from '@/lib/finance/documents';
import { updateFinanceAction } from '@/lib/finance/actions';
import { sectionPath } from '@republica/deep-links';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.finance');
  return { title: t('title') };
}

const LOCALE = 'pt-PT';
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border border-line bg-card p-5"
    >
      <h2 id={id} className="font-heading text-h5 text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Command({
  id,
  command,
  label,
  variant,
}: {
  id: string;
  command: 'confirm' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
}) {
  return (
    <form action={financeCommandAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/**
 * Uma entrada no painel (entrega 3.2c): editar enquanto está por confirmar, confirmar
 * (só outra pessoa que não quem preparou), apagar por confirmar, anular publicada com
 * motivo. Funciona sem JavaScript.
 */
export default async function FinanceEntryPage({
  params,
  searchParams,
}: PageProps<'/financas/[id]'>) {
  const { id } = await params;
  const t = await getTranslations('admin.finance');
  const tPublic = await getTranslations('transparency');
  const te = await getTranslations('admin.editor');
  const query = await searchParams;
  const me = await getMe();
  const allowed = me !== null && canSee(me.permissions, 'finance');
  const back = (
    <Link
      href="/financas"
      className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      {te('back')}
    </Link>
  );
  if (!allowed) {
    return (
      <div className="flex max-w-3xl flex-col gap-5">
        {back}
        <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
        <ErrorState message={te('errors.forbidden')} />
      </div>
    );
  }

  const entry = await loadOr404(async () => (await authedApi()).admin.finance.get(id));
  const done = first(query.feito);
  const error = first(query.erro);
  const errorText = !error
    ? null
    : t.has(`errors.${error}`)
      ? t(`errors.${error}`)
      : te.has(`errors.${error}`)
        ? te(`errors.${error}`)
        : te('errors.unavailable');
  const pending = entry.status === 'pending';

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      {back}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FinanceStatusBadge status={entry.status} />
          <span className="text-caption text-fg-muted">
            {tPublic(`kind.${entry.kind}`)} · {formatDate(`${entry.date}T12:00:00Z`, LOCALE)}
          </span>
        </div>
        <h1 className="font-editorial text-h2 text-fg">{entry.description}</h1>
        <p className="font-heading text-h4 font-semibold text-fg">
          {formatAmount(entry.amount, LOCALE)}
        </p>
        <p className="flex flex-wrap gap-x-4 text-body-sm text-fg-muted">
          {entry.preparedBy && (
            <span>{t('preparedBy', { name: entry.preparedBy.name ?? t('noName') })}</span>
          )}
          {entry.confirmedBy && (
            <span>{t('confirmedBy', { name: entry.confirmedBy.name ?? t('noName') })}</span>
          )}
        </p>
        {entry.status === 'voided' && (
          <p className="text-body-sm text-negative">
            {tPublic('voidedReason', { reason: entry.voidReason ?? '' })}
          </p>
        )}
        {!pending && (
          <a
            href={`${config.webUrl}${sectionPath('transparency')}/entradas`}
            className="inline-flex min-h-11 items-center gap-1 self-start text-body-sm font-semibold text-link hover:underline"
          >
            {t('viewOnSite')}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        )}
      </div>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}

      <div className="grid gap-6 desktop:grid-cols-[1fr_20rem] desktop:items-start">
        <div className="order-2 min-w-0 desktop:order-1">
          {pending && (
            <FinanceForm
              entry={entry}
              documents={await loadPublishedDocuments()}
              action={updateFinanceAction}
            />
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          <Panel id="sec-publicacao" title={t('sections.publication')}>
            {pending ? (
              <>
                {entry.canConfirm ? (
                  <>
                    <p className="text-body-sm text-fg-muted">{t('confirmHint')}</p>
                    <Command
                      id={entry.id}
                      command="confirm"
                      label={t('confirm')}
                      variant="primary"
                    />
                  </>
                ) : (
                  <p className="text-body-sm text-fg">{t('samePerson')}</p>
                )}
                <Command id={entry.id} command="delete" label={t('delete')} variant="secondary" />
              </>
            ) : entry.status === 'published' ? (
              <form action={financeCommandAction} className="flex flex-col gap-2">
                <input type="hidden" name="id" value={entry.id} />
                <input type="hidden" name="command" value="void" />
                <p className="text-body-sm text-fg-muted">{t('voidHint')}</p>
                <label htmlFor="motivo" className="text-body-sm font-semibold text-fg">
                  {t('voidReason')}
                </label>
                <textarea
                  id="motivo"
                  name="reason"
                  rows={3}
                  minLength={5}
                  maxLength={FINANCE_VOID_REASON_MAX}
                  required
                  className={fieldClass}
                />
                <Button type="submit" size="sm" variant="destructive">
                  {t('voidConfirm')}
                </Button>
              </form>
            ) : (
              <p className="text-body-sm text-fg-muted">
                {tPublic('voidedReason', { reason: entry.voidReason ?? '' })}
              </p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
