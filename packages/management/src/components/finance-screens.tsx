import { formatAmount, formatDate } from '@republica/localization/format';
import {
  Button,
  buttonVariants,
  Card,
  cn,
  EmptyState,
  ErrorState,
  FormMessage,
} from '@republica/ui';
import {
  FINANCE_STATUSES,
  FINANCE_VOID_REASON_MAX,
  type AdminFinanceEntry,
  type FinanceStatus,
} from '@republica/validation';
import { ExternalLink, Plus, TriangleAlert } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import type { EditorAction } from '../form';
import { Pagination } from './content-list';
import { FinanceForm } from './finance-form';
import { FinanceStatusBadge } from './finance-status';
import { HiddenFields } from './hidden-fields';
import { BackLink, Panel } from './poll-screens';

/**
 * Os ecrãs da tesouraria (entregas 3.2c e 3B.9b), iguais no painel da plataforma e no de cada
 * organização. Cada painel carrega os dados com a sua API e passa o caminho da tesouraria
 * nele (`base`), as suas Server Actions, os documentos que podem servir de suporte e os campos
 * escondidos que elas precisam (`hidden`, ex.: a organização). A API volta a verificar cada
 * pedido e garante que quem lança não confirma.
 */

const LOCALE = 'pt-PT';
const fieldClass =
  'rounded-md border border-line bg-canvas px-3 py-2 text-body-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

export const isFinanceStatus = (v: string | undefined): v is FinanceStatus =>
  (FINANCE_STATUSES as readonly string[]).includes(v ?? '');

/** Entradas por confirmar, publicadas e anuladas, mais recentes primeiro. */
export async function FinanceListScreen({
  base,
  allowed,
  page,
  status,
  cursor,
  done,
  error,
}: {
  base: string;
  allowed: boolean;
  page: { data: AdminFinanceEntry[]; nextCursor: string | null } | null;
  status: FinanceStatus | undefined;
  cursor: string | undefined;
  done: string | undefined;
  error: string | undefined;
}) {
  const t = await getTranslations('admin.finance');
  const tPublic = await getTranslations('transparency');
  const te = await getTranslations('admin.editor.errors');
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-editorial text-h2 text-fg">{t('title')}</h1>
          <p className="text-body text-fg-muted">{t('intro')}</p>
        </div>
        {allowed && (
          <Link href={`${base}/nova`} className={buttonVariants({ size: 'sm' })}>
            <Plus aria-hidden />
            {t('new')}
          </Link>
        )}
      </header>
      {done && t.has(`done.${done}`) && (
        <FormMessage tone="success">{t(`done.${done}`)}</FormMessage>
      )}
      {error && (
        <FormMessage tone="error">{te.has(error) ? te(error) : te('unavailable')}</FormMessage>
      )}
      {!allowed ? (
        <ErrorState message={te('forbidden')} />
      ) : (
        <>
          <nav aria-label={t('filter')}>
            <ul className="flex flex-wrap gap-2">
              {([undefined, ...FINANCE_STATUSES] as const).map((s) => (
                <li key={s ?? 'all'}>
                  <Link
                    href={s ? `${base}?estado=${s}` : base}
                    aria-current={s === status ? 'page' : undefined}
                    className={cn(
                      'inline-flex min-h-11 items-center rounded-full border px-4 text-body-sm font-semibold',
                      s === status
                        ? 'border-transparent bg-fg text-canvas'
                        : 'border-line text-fg hover:bg-canvas-subtle',
                    )}
                  >
                    {t(`filters.${s ?? 'all'}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Card className="px-5">
            {!page ? (
              <ErrorState message={t('error')} />
            ) : page.data.length === 0 ? (
              <EmptyState message={t('empty')} />
            ) : (
              <ul aria-label={t(`filters.${status ?? 'all'}`)} className="divide-y divide-line">
                {page.data.map((e) => (
                  <li key={e.id} className="flex flex-col gap-2 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <FinanceStatusBadge status={e.status} />
                      {e.canConfirm && (
                        <span className="rounded-full bg-link/10 px-3 py-1 text-caption text-link">
                          {t('toConfirm')}
                        </span>
                      )}
                      {e.lawWarnings.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-caution/10 px-3 py-1 text-caption text-caution">
                          <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
                          {t('law.badge', { count: e.lawWarnings.length })}
                        </span>
                      )}
                    </div>
                    <h2 className="font-heading text-h6 text-fg">
                      <Link href={`${base}/${e.id}`} className="hover:underline">
                        {e.description}
                      </Link>
                    </h2>
                    <p className="flex flex-wrap gap-x-4 text-caption text-fg-muted">
                      <span>{formatDate(`${e.date}T12:00:00Z`, LOCALE)}</span>
                      <span>{tPublic(`kind.${e.kind}`)}</span>
                      <span className="font-semibold text-fg">
                        {formatAmount(e.amount, LOCALE)}
                      </span>
                      {e.preparedBy && (
                        <span>{t('preparedBy', { name: e.preparedBy.name ?? t('noName') })}</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {page && (
            <Pagination
              path={base}
              filters={{ estado: status }}
              cursor={cursor}
              nextCursor={page.nextCursor}
            />
          )}
        </>
      )}
    </div>
  );
}

/** O que a entrada pode levar no formulário: documentos de suporte e as notas dos partidos. */
export interface FinanceFormData {
  /** Documentos publicados e públicos do dono (a plataforma não tem). */
  documents: { slug: string; title: string }[];
  /** Um partido: o formulário lembra as regras da lei (Lei n.º 102/V/99). */
  party: boolean;
}

/** Lançar uma entrada: fica por confirmar até outra pessoa a confirmar. */
export async function FinanceNewScreen({
  base,
  allowed,
  action,
  data,
  hidden,
}: {
  base: string;
  allowed: boolean;
  action: EditorAction;
  data: FinanceFormData;
  hidden?: Record<string, string> | undefined;
}) {
  const t = await getTranslations('admin.finance');
  const te = await getTranslations('admin.editor');
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <BackLink href={base} label={te('back')} />
      <h1 className="font-editorial text-h2 text-fg">{t('new')}</h1>
      {allowed ? (
        <FinanceForm
          entry={null}
          documents={data.documents}
          party={data.party}
          action={action}
          hidden={hidden}
        />
      ) : (
        <ErrorState message={te('errors.forbidden')} />
      )}
    </div>
  );
}

/** Botão de uma ação sobre a entrada (confirmar, apagar), sem JavaScript. */
function Command({
  id,
  command,
  label,
  variant,
  action,
  hidden,
}: {
  id: string;
  command: 'confirm' | 'delete';
  label: string;
  variant: 'primary' | 'secondary';
  action: (form: FormData) => Promise<void>;
  hidden?: Record<string, string> | undefined;
}) {
  return (
    <form action={action}>
      <HiddenFields fields={hidden} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="command" value={command} />
      <Button type="submit" size="sm" variant={variant} className="w-full">
        {label}
      </Button>
    </form>
  );
}

/**
 * Uma entrada no painel: editar enquanto está por confirmar, confirmar (só outra pessoa que
 * não quem preparou), apagar por confirmar e anular publicada com motivo. Os avisos da lei
 * que quem lançou aceitou aparecem ao lado, para quem confirma. Sem JavaScript.
 */
export async function FinanceDetailScreen({
  base,
  entry,
  done,
  error,
  updateAction,
  commandAction,
  data,
  siteUrl,
  hidden,
  writable = true,
}: {
  base: string;
  entry: AdminFinanceEntry;
  done: string | undefined;
  error: string | undefined;
  updateAction: EditorAction;
  commandAction: (form: FormData) => Promise<void>;
  data: FinanceFormData;
  /** As contas no site (publicadas ou anuladas); sem página pública, nada. */
  siteUrl?: string | undefined;
  hidden?: Record<string, string> | undefined;
  /** Organização suspensa ou arquivada: só leitura. */
  writable?: boolean;
}) {
  const t = await getTranslations('admin.finance');
  const tPublic = await getTranslations('transparency');
  const te = await getTranslations('admin.editor');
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
      <BackLink href={base} label={te('back')} />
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
        {!pending && siteUrl && (
          <a
            href={siteUrl}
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
          {pending && writable ? (
            <FinanceForm
              entry={entry}
              documents={data.documents}
              party={data.party}
              action={updateAction}
              hidden={hidden}
            />
          ) : (
            !writable && <p className="text-body-sm text-fg-muted">{te('errors.readOnly')}</p>
          )}
        </div>
        <div className="order-1 flex flex-col gap-6 desktop:order-2">
          {entry.lawWarnings.length > 0 && (
            <Panel id="sec-avisos" title={t('law.accepted')}>
              <p className="text-body-sm text-fg-muted">{t('law.acceptedHint')}</p>
              <ul className="flex list-disc flex-col gap-2 pl-5 text-body-sm text-fg">
                {entry.lawWarnings.map((w) => (
                  <li key={w}>{t(`law.warnings.${w}`)}</li>
                ))}
              </ul>
            </Panel>
          )}
          {writable && (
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
                        action={commandAction}
                        hidden={hidden}
                      />
                    </>
                  ) : (
                    <p className="text-body-sm text-fg">{t('samePerson')}</p>
                  )}
                  <Command
                    id={entry.id}
                    command="delete"
                    label={t('delete')}
                    variant="secondary"
                    action={commandAction}
                    hidden={hidden}
                  />
                </>
              ) : entry.status === 'published' ? (
                <form action={commandAction} className="flex flex-col gap-2">
                  <HiddenFields fields={hidden} />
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
          )}
        </div>
      </div>
    </div>
  );
}
