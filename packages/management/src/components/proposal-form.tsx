'use client';

import type { CmsProposal } from '@republica/validation';
import { PROPOSAL_PRIORITIES, PROPOSAL_SECTORS } from '@republica/validation';
import { SelectField, TextAreaField, TextField, type SelectOption } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { INDICATOR_ROWS, SOURCE_ROWS, type EditorAction, type EditorState } from '../form';
import { EditorError, SaveBar, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';

export interface Territory {
  regions: { slug: string; name: string; municipalities: { slug: string; name: string }[] }[];
}

const LONG_FIELDS = ['problem', 'diagnosis', 'objective', 'solution', 'beneficiaries'] as const;

/**
 * Criar ou editar uma proposta. Os nomes dos campos são os da API; `action` é a de criar ou a
 * de guardar, a do painel onde está.
 */
export function ProposalForm({
  proposal,
  territory,
  initialFields,
  action,
  hidden,
}: {
  proposal: CmsProposal | null;
  territory: Territory;
  initialFields?: Record<string, string> | undefined;
  action: EditorAction;
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations();
  const tf = useTranslations('admin.editor.fields');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, value, general } = useEditor(state, initialFields);
  const p = proposal;

  const sectorOptions: SelectOption[] = PROPOSAL_SECTORS.map((s) => ({
    value: s,
    label: t(`proposals.sector.${s}`),
  }));
  const priorityOptions = PROPOSAL_PRIORITIES.map((s) => ({
    value: s,
    label: t(`proposalsPage.priority.${s}`),
  }));
  const municipalityOptions = territory.regions.map((r) => ({
    group: r.name,
    options: r.municipalities.map((m) => ({ value: m.slug, label: m.name })),
  }));

  return (
    // `key`: depois de um envio com erro, os campos mostram o que foi enviado.
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <HiddenFields fields={hidden} />
      {p && (
        <>
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="version" value={p.version} />
        </>
      )}
      <EditorError message={general} />

      <Section id="sec-identificacao" title={t('admin.editor.sections.identification')}>
        <TextField
          name="title"
          label={tf('title')}
          defaultValue={value('title', p?.title)}
          maxLength={200}
          required
          error={error('title')}
        />
        <TextAreaField
          name="summary"
          label={tf('summary')}
          hint={t('admin.editor.hints.summary')}
          defaultValue={value('summary', p?.summary)}
          maxLength={600}
          rows={3}
          error={error('summary')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="sector"
            label={tf('sector')}
            options={sectorOptions}
            placeholder=""
            defaultValue={value('sector', p?.sector)}
            required
            error={error('sector')}
          />
          <SelectField
            name="priority"
            label={tf('priority')}
            options={priorityOptions}
            defaultValue={value('priority', p?.priority ?? 'medium')}
            error={error('priority')}
          />
        </div>
        <SelectField
          name="municipality"
          label={tf('municipality')}
          options={municipalityOptions}
          placeholder={tf('national')}
          defaultValue={value('municipality', p?.municipality?.slug)}
          error={error('municipality')}
        />
      </Section>

      <Section id="sec-conteudo" title={t('admin.editor.sections.content')}>
        {LONG_FIELDS.map((field) => (
          <TextAreaField
            key={field}
            name={field}
            label={t(`proposalsPage.sections.${field}`)}
            defaultValue={value(field, p?.[field])}
            maxLength={20000}
            rows={6}
            error={error(field)}
          />
        ))}
      </Section>

      <Section id="sec-ficha" title={t('admin.editor.sections.facts')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="estimatedCost"
            label={tf('estimatedCost')}
            hint={t('admin.editor.hints.estimatedCost')}
            inputMode="decimal"
            defaultValue={value('estimatedCost', p?.estimatedCost)}
            error={error('estimatedCost')}
          />
          <TextField
            name="timelineMonths"
            label={tf('timelineMonths')}
            inputMode="numeric"
            defaultValue={value('timelineMonths', p?.timelineMonths)}
            error={error('timelineMonths')}
          />
        </div>
        <TextField
          name="fundingSource"
          label={tf('fundingSource')}
          defaultValue={value('fundingSource', p?.fundingSource)}
          maxLength={500}
          error={error('fundingSource')}
        />
      </Section>

      <Section
        id="sec-indicadores"
        title={t('admin.editor.sections.indicators')}
        hint={t('admin.editor.hints.indicators')}
      >
        {Array.from({ length: INDICATOR_ROWS }, (_, i) => {
          const saved = p?.indicators[i];
          const n = i + 1;
          return (
            <fieldset
              key={i}
              className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-[2fr_1fr_1fr]"
            >
              <legend className="sr-only">{tf('indicatorName', { n })}</legend>
              <TextField
                name={`indicators.${i}.name`}
                label={tf('indicatorName', { n })}
                defaultValue={value(`indicators.${i}.name`, saved?.name)}
                maxLength={200}
                error={error(`indicators.${i}.name`)}
              />
              <TextField
                name={`indicators.${i}.target`}
                label={tf('indicatorTarget', { n })}
                inputMode="decimal"
                defaultValue={value(`indicators.${i}.target`, saved?.target)}
                error={error(`indicators.${i}.target`)}
              />
              <TextField
                name={`indicators.${i}.unit`}
                label={tf('indicatorUnit', { n })}
                defaultValue={value(`indicators.${i}.unit`, saved?.unit)}
                maxLength={40}
                error={error(`indicators.${i}.unit`)}
              />
            </fieldset>
          );
        })}
      </Section>

      <Section
        id="sec-fontes"
        title={t('admin.editor.sections.sources')}
        hint={t('admin.editor.hints.sources')}
      >
        {error('sources') && (
          <p className="text-caption font-semibold text-negative">{error('sources')}</p>
        )}
        {Array.from({ length: SOURCE_ROWS }, (_, i) => {
          const saved = p?.sources[i];
          const n = i + 1;
          return (
            <fieldset
              key={i}
              className="grid min-w-0 gap-3 [&>*]:min-w-0 sm:grid-cols-[2fr_2fr_1fr]"
            >
              <legend className="sr-only">{tf('sourceTitle', { n })}</legend>
              <TextField
                name={`sources.${i}.title`}
                label={tf('sourceTitle', { n })}
                defaultValue={value(`sources.${i}.title`, saved?.title)}
                maxLength={300}
                error={error(`sources.${i}.title`)}
              />
              <TextField
                name={`sources.${i}.url`}
                label={tf('sourceUrl', { n })}
                type="url"
                inputMode="url"
                placeholder={t('admin.editor.hints.sourceUrl')}
                defaultValue={value(`sources.${i}.url`, saved?.url)}
                error={error(`sources.${i}.url`)}
              />
              <TextField
                name={`sources.${i}.publishedAt`}
                label={tf('sourceDate', { n })}
                defaultValue={value(`sources.${i}.publishedAt`, saved?.publishedAt)}
                maxLength={40}
                error={error(`sources.${i}.publishedAt`)}
              />
            </fieldset>
          );
        })}
      </Section>

      <SaveBar
        mode={p ? 'edit' : 'create'}
        slug={value('slug', p?.slug)}
        slugLocked={Boolean(p?.publishedAt)}
        error={error}
      />
    </form>
  );
}
