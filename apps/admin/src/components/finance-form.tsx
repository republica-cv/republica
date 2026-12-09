'use client';

import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  FINANCE_CATEGORIES_BY_KIND,
  FINANCE_COUNTERPARTIES,
  FINANCE_COUNTERPARTY_MAX,
  FINANCE_DESCRIPTION_MAX,
  FINANCE_KINDS,
  type AdminFinanceEntry,
} from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorState } from '@/lib/cms/form';
import { createFinanceAction, updateFinanceAction } from '@/lib/finance/actions';
import { EditorError, Section, useEditor } from './editor/shared';

/**
 * Lançar ou editar uma entrada (só enquanto está por confirmar). Funciona sem JavaScript:
 * as categorias aparecem agrupadas por tipo e a API valida a combinação. Doações e
 * pessoas singulares nunca levam nome.
 */
export function FinanceForm({
  entry,
  documents,
}: {
  entry: AdminFinanceEntry | null;
  documents: { slug: string; title: string }[];
}) {
  const t = useTranslations('admin.finance');
  const tPublic = useTranslations('transparency');
  const tErrors = useTranslations('admin.finance.errors');
  const [state, formAction] = useActionState(
    entry ? updateFinanceAction : createFinanceAction,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state);
  const message = state.error && tErrors.has(state.error) ? tErrors(state.error) : general;
  const field = (name: string, saved: string | null | undefined) => value(name, saved);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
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
      </Section>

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

      <div>
        <SubmitButton
          label={entry ? t('save') : t('create')}
          pending={entry ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
