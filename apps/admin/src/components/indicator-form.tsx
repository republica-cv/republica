'use client';

import { FormMessage, SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  INDICATOR_DECIMALS_MAX,
  INDICATOR_DESCRIPTION_MAX,
  INDICATOR_FREQUENCIES,
  INDICATOR_METHODOLOGY_MAX,
  INDICATOR_SOURCE_NAME_MAX,
  INDICATOR_SOURCE_URL_MAX,
  INDICATOR_THEMES,
  INDICATOR_TITLE_MAX,
  INDICATOR_UNIT_MAX,
  indicatorValuesText,
  type AdminIndicator,
} from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorState } from '@republica/management/form';
import {
  createIndicatorAction,
  saveIndicatorValuesAction,
  updateIndicatorAction,
  type ValuesState,
} from '@/lib/observatory/actions';
import { EditorError, Section, useEditor } from '@republica/management/components/editor-shared';

/** Erro geral: os do Observatório (ex.: `has_values`) ou os do editor. */
function useGeneral(state: EditorState, fallback: string | undefined) {
  const t = useTranslations('admin.observatory.errors');
  return state.error && t.has(state.error) ? t(state.error) : fallback;
}

/**
 * Criar ou editar um indicador. A fonte e a metodologia são obrigatórias desde o início
 * (nunca números sem fonte); a frequência só muda enquanto não houver valores.
 */
export function IndicatorForm({ indicator }: { indicator: AdminIndicator | null }) {
  const t = useTranslations('admin.observatory');
  const tData = useTranslations('observatory');
  const [state, formAction] = useActionState(
    indicator ? updateIndicatorAction : createIndicatorAction,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state);
  const message = useGeneral(state, general);
  const locked = (indicator?.valuesCount ?? 0) > 0;
  const field = (name: string, saved: string | number | null | undefined) => value(name, saved);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      {indicator && <input type="hidden" name="id" value={indicator.id} />}
      <EditorError message={message} />

      <Section id="sec-indicador" title={t('sections.indicator')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="theme"
            label={t('fields.theme')}
            options={INDICATOR_THEMES.map((th) => ({ value: th, label: tData(`themes.${th}`) }))}
            defaultValue={field('theme', indicator?.theme ?? 'population')}
            error={error('theme')}
          />
          {locked ? (
            <div className="flex flex-col gap-1">
              {/* Bloqueada: vai escondida (um select desativado não é enviado). */}
              <input type="hidden" name="frequency" value={indicator?.frequency} />
              <TextField
                name="frequencyShown"
                label={t('fields.frequency')}
                hint={t('fields.frequencyLocked')}
                defaultValue={tData(`frequency.${indicator?.frequency ?? 'year'}`)}
                readOnly
              />
            </div>
          ) : (
            <SelectField
              name="frequency"
              label={t('fields.frequency')}
              options={INDICATOR_FREQUENCIES.map((f) => ({
                value: f,
                label: tData(`frequency.${f}`),
              }))}
              defaultValue={field('frequency', indicator?.frequency ?? 'year')}
              error={error('frequency')}
            />
          )}
        </div>
        <TextField
          name="title"
          label={t('fields.title')}
          defaultValue={field('title', indicator?.title)}
          maxLength={INDICATOR_TITLE_MAX}
          required
          error={error('title')}
        />
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description', indicator?.description)}
          maxLength={INDICATOR_DESCRIPTION_MAX}
          rows={3}
          error={error('description')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="unit"
            label={t('fields.unit')}
            hint={t('fields.unitHint')}
            defaultValue={field('unit', indicator?.unit)}
            maxLength={INDICATOR_UNIT_MAX}
            required
            error={error('unit')}
          />
          <TextField
            name="decimals"
            type="number"
            inputMode="numeric"
            min={0}
            max={INDICATOR_DECIMALS_MAX}
            label={t('fields.decimals')}
            defaultValue={field('decimals', indicator?.decimals ?? 1)}
            error={error('decimals')}
          />
        </div>
      </Section>

      <Section id="sec-fonte" title={t('sections.source')} hint={t('sections.sourceHint')}>
        <TextField
          name="sourceName"
          label={t('fields.sourceName')}
          hint={t('fields.sourceNameHint')}
          defaultValue={field('sourceName', indicator?.source.name)}
          maxLength={INDICATOR_SOURCE_NAME_MAX}
          required
          error={error('sourceName')}
        />
        <TextField
          name="sourceUrl"
          type="url"
          label={t('fields.sourceUrl')}
          defaultValue={field('sourceUrl', indicator?.source.url)}
          maxLength={INDICATOR_SOURCE_URL_MAX}
          required
          error={error('sourceUrl')}
        />
        <TextAreaField
          name="methodology"
          label={t('fields.methodology')}
          hint={t('fields.methodologyHint')}
          defaultValue={field('methodology', indicator?.methodology)}
          maxLength={INDICATOR_METHODOLOGY_MAX}
          rows={5}
          required
          error={error('methodology')}
        />
      </Section>

      <div>
        <SubmitButton
          label={indicator ? t('save') : t('create')}
          pending={indicator ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}

/**
 * Valores do indicador: um período por linha, colados de uma folha de cálculo ou do CSV
 * exportado. Linhas com problemas ficam assinaladas e nada se guarda.
 */
export function IndicatorValuesForm({ indicator }: { indicator: AdminIndicator }) {
  const t = useTranslations('admin.observatory');
  const [state, formAction] = useActionState(saveIndicatorValuesAction, {} as ValuesState);
  const { value, general } = useEditor(state);
  const message = useGeneral(state, general);
  const lines = state.lines ?? [];

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="id" value={indicator.id} />
      <input type="hidden" name="frequency" value={indicator.frequency} />
      {state.error !== 'import' && <EditorError message={message} />}
      {lines.length > 0 && (
        <FormMessage tone="error">
          <span className="flex flex-col gap-1">
            <span>{t('import.summary', { count: lines.length })}</span>
            <ul className="list-disc pl-5">
              {lines.slice(0, 10).map((l) => (
                <li key={l.line}>{t(`import.${l.issue}`, { line: l.line })}</li>
              ))}
            </ul>
          </span>
        </FormMessage>
      )}
      <TextAreaField
        name="values"
        label={t('fields.values')}
        hint={t('fields.valuesHint', { example: t(`periodExample.${indicator.frequency}`) })}
        defaultValue={value('values', indicatorValuesText(indicator.values))}
        rows={Math.min(16, Math.max(6, indicator.values.length + 2))}
        spellCheck={false}
        className="font-mono"
        error={lines.length > 0 ? t('import.summary', { count: lines.length }) : undefined}
      />
      <div>
        <SubmitButton label={t('saveValues')} pending={t('savingValues')} />
      </div>
    </form>
  );
}
