'use client';

import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  FINANCE_CATEGORIES_BY_KIND,
  FINANCE_COUNTERPARTIES,
  FINANCE_COUNTERPARTY_MAX,
  FINANCE_DESCRIPTION_MAX,
  FINANCE_KINDS,
  FINANCE_PAYMENT_METHODS,
  type AdminFinanceEntry,
} from '@republica/validation';
import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorAction, EditorState } from '../form';
import { EditorError, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';

/**
 * Lançar ou editar uma entrada (só enquanto está por confirmar). Funciona sem JavaScript:
 * as categorias aparecem agrupadas por tipo e a API valida a combinação. Doações e
 * pessoas singulares nunca levam nome. Sem documentos para escolher (as contas da
 * plataforma), não há secção de suporte. Nos partidos, lembra as regras da lei e, quando a
 * API dá avisos (3B.9b), mostra-os junto ao botão: só grava com a caixa marcada.
 */
export function FinanceForm({
  entry,
  documents,
  party = false,
  action,
  hidden,
}: {
  entry: AdminFinanceEntry | null;
  documents: { slug: string; title: string }[];
  /** As contas de um partido (Lei n.º 102/V/99). */
  party?: boolean;
  /** Criar ou guardar (cada painel passa a sua Server Action). */
  action: EditorAction;
  /** Campos que a Server Action precisa (ex.: a organização). */
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.finance');
  const tPublic = useTranslations('transparency');
  const tErrors = useTranslations('admin.finance.errors');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, value, general } = useEditor(state);
  const message = state.error && tErrors.has(state.error) ? tErrors(state.error) : general;
  const field = (name: string, saved: string | null | undefined) => value(name, saved);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <HiddenFields fields={hidden} />
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <EditorError message={message} />

      <Section id="sec-entrada" title={t('sections.entry')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="kind"
            label={t('fields.kind')}
            options={FINANCE_KINDS.map((k) => ({ value: k, label: tPublic(`kind.${k}`) }))}
            defaultValue={field('kind', entry?.kind ?? 'expense')}
            error={error('kind')}
          />
          <SelectField
            name="category"
            label={t('fields.category')}
            hint={t('fields.categoryHint')}
            placeholder={t('fields.noCategory')}
            // Despesas e contratos têm as mesmas categorias: um só grupo.
            options={[
              { group: tPublic('kinds.revenue'), kind: 'revenue' as const },
              {
                group: `${tPublic('kinds.expense')} / ${tPublic('kinds.contract')}`,
                kind: 'expense' as const,
              },
            ].map(({ group, kind }) => ({
              group,
              options: FINANCE_CATEGORIES_BY_KIND[kind].map((c) => ({
                value: c,
                label: tPublic(`categories.${c}`),
              })),
            }))}
            defaultValue={field('category', entry?.category)}
            error={error('category')}
          />
          <TextField
            name="date"
            type="date"
            label={t('fields.date')}
            defaultValue={field('date', entry?.date)}
            required
            error={error('date')}
          />
          <TextField
            name="amount"
            inputMode="decimal"
            label={t('fields.amount')}
            hint={t('fields.amountHint')}
            defaultValue={field('amount', entry?.amount.replace('.', ','))}
            required
            error={error('amount')}
          />
          <SelectField
            name="paymentMethod"
            label={t('fields.paymentMethod')}
            hint={t('fields.paymentMethodHint')}
            placeholder={t('fields.noPaymentMethod')}
            options={FINANCE_PAYMENT_METHODS.map((m) => ({
              value: m,
              label: t(`paymentMethod.${m}`),
            }))}
            defaultValue={field('paymentMethod', entry?.paymentMethod)}
            error={error('paymentMethod')}
          />
        </div>
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description', entry?.description)}
          maxLength={FINANCE_DESCRIPTION_MAX}
          rows={3}
          required
          error={error('description')}
        />
      </Section>

      <Section id="sec-quem" title={t('sections.who')} hint={t('sections.whoHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="counterpartyKind"
            label={t('fields.counterpartyKind')}
            placeholder={t('fields.noCounterparty')}
            options={FINANCE_COUNTERPARTIES.map((c) => ({
              value: c,
              label: t(`counterparty.${c}`),
            }))}
            defaultValue={field('counterpartyKind', entry?.counterparty.kind)}
            error={error('counterpartyKind')}
          />
          <TextField
            name="counterpartyName"
            label={t('fields.counterpartyName')}
            hint={t('fields.counterpartyNameHint')}
            defaultValue={field('counterpartyName', entry?.counterparty.name)}
            maxLength={FINANCE_COUNTERPARTY_MAX}
            error={error('counterpartyName')}
          />
        </div>
        {party && <p className="text-caption text-fg-muted">{t('law.partyNote')}</p>}
      </Section>

      {(documents.length > 0 || entry?.document) && (
        <Section id="sec-suporte" title={t('sections.support')} hint={t('sections.supportHint')}>
          <SelectField
            name="document"
            label={t('fields.document')}
            placeholder={t('fields.noDocument')}
            options={documents.map((d) => ({ value: d.slug, label: d.title }))}
            defaultValue={field('document', entry?.document?.slug)}
            error={error('document')}
          />
        </Section>
      )}

      {state.law && state.law.length > 0 && (
        <section
          aria-labelledby="sec-lei"
          className="flex flex-col gap-3 rounded-lg border border-caution/40 bg-caution/10 p-5"
        >
          <h2 id="sec-lei" className="flex items-center gap-2 font-heading text-h5 text-fg">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-caution" />
            {t('law.title')}
          </h2>
          <p className="text-body-sm text-fg">{t('law.intro')}</p>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-body-sm text-fg">
            {state.law.map((w) => (
              <li key={w}>{t.has(`law.warnings.${w}`) ? t(`law.warnings.${w}`) : w}</li>
            ))}
          </ul>
          <label className="flex min-h-11 items-center gap-3 text-body-sm font-semibold text-fg">
            <input
              type="checkbox"
              name="acknowledgeLaw"
              value="1"
              className="size-6 shrink-0 accent-primary"
            />
            {t('law.acknowledge')}
          </label>
        </section>
      )}

      <div>
        <SubmitButton
          label={entry ? t('save') : t('create')}
          pending={entry ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
