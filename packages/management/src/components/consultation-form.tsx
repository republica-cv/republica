'use client';

import {
  CONSULTATION_DESCRIPTION_MAX,
  CONSULTATION_OPTIONS_MAX,
  CONSULTATION_PROMPT_MAX,
  CONSULTATION_QUESTION_KINDS,
  CONSULTATION_SCALE_LABEL_MAX,
  CONSULTATION_SCOPES,
  CONSULTATION_TITLE_MAX,
  POLL_AUDIENCES,
  POLL_RESULTS_VISIBILITIES,
  POLL_VISIBILITIES,
  type AdminConsultation,
  type Territory,
} from '@republica/validation';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorAction, EditorState } from '../form';
import { consultationToFields, QUESTION_ROWS } from '../consultations/form';
import { EditorError, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';
import type { ParticipationOwner } from './poll-form';

/**
 * Criar ou editar o rascunho de uma consulta: dados, quem responde (âmbito territorial) e o
 * questionário em blocos fixos (sem JavaScript; um bloco com a pergunta vazia não conta).
 * Depois de publicada, a consulta já não se edita. As da plataforma são para qualquer conta,
 * públicas, nacionais e sem proposta (as propostas são das organizações, 3B.7).
 */
export function ConsultationForm({
  consultation,
  territory,
  proposals,
  action,
  owner,
  hidden,
}: {
  /** Criar ou guardar (cada painel passa a sua Server Action). */
  action: EditorAction;
  consultation: AdminConsultation | null;
  territory: Territory;
  /** As propostas do dono a que a consulta se pode ligar (nenhuma na plataforma). */
  proposals: { id: string; title: string }[];
  owner: ParticipationOwner;
  /** Campos que a Server Action do painel precisa (ex.: a organização). */
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.consultations');
  const tPolls = useTranslations('admin.polls');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, value, general } = useEditor(state);
  const saved = consultationToFields(consultation);
  const field = (name: string) => value(name, saved[name]);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <HiddenFields fields={hidden} />
      {consultation && <input type="hidden" name="id" value={consultation.id} />}
      <EditorError message={general} />

      <Section id="sec-consulta" title={t('sections.about')}>
        <TextField
          name="title"
          label={t('fields.title')}
          defaultValue={field('title')}
          maxLength={CONSULTATION_TITLE_MAX}
          required
          error={error('title')}
        />
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description')}
          maxLength={CONSULTATION_DESCRIPTION_MAX}
          rows={4}
          error={error('description')}
        />
        {owner === 'organization' && (
          <SelectField
            name="proposalId"
            label={t('fields.proposal')}
            options={[
              { value: '', label: t('fields.noProposal') },
              ...proposals.map((p) => ({ value: p.id, label: p.title })),
            ]}
            defaultValue={field('proposalId')}
            error={error('proposalId')}
          />
        )}
      </Section>

      <Section
        id="sec-regras"
        title={t('sections.rules')}
        hint={owner === 'platform' ? t('fields.platformNote') : t('fields.scopeHint')}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {owner === 'organization' && (
            <>
              <SelectField
                name="audience"
                label={t('fields.audience')}
                options={POLL_AUDIENCES.map((a) => ({
                  value: a,
                  label: tPolls(`audience.${a}`),
                }))}
                defaultValue={field('audience')}
                error={error('audience')}
              />
              <SelectField
                name="visibility"
                label={t('fields.visibility')}
                options={POLL_VISIBILITIES.map((v) => ({
                  value: v,
                  label: tPolls(`visibility.${v}`),
                }))}
                defaultValue={field('visibility')}
                error={error('visibility')}
              />
              <SelectField
                name="scope"
                label={t('fields.scope')}
                options={CONSULTATION_SCOPES.map((s) => ({ value: s, label: t(`scopes.${s}`) }))}
                defaultValue={field('scope')}
                error={error('scope')}
              />
              <SelectField
                name="scopeRegion"
                label={t('fields.region')}
                options={[
                  { value: '', label: '—' },
                  ...territory.regions.map((r) => ({ value: r.slug, label: r.name })),
                ]}
                defaultValue={field('scopeRegion')}
                error={error('scopeRegion')}
              />
              <SelectField
                name="scopeMunicipality"
                label={t('fields.municipality')}
                placeholder="—"
                options={territory.regions.map((r) => ({
                  group: r.name,
                  options: r.municipalities.map((m) => ({ value: m.slug, label: m.name })),
                }))}
                defaultValue={field('scopeMunicipality')}
                error={error('scopeMunicipality')}
              />
            </>
          )}
          <SelectField
            name="resultsVisibility"
            label={t('fields.resultsVisibility')}
            options={POLL_RESULTS_VISIBILITIES.map((v) => ({
              value: v,
              label: tPolls(`resultsVisibility.${v}`),
            }))}
            defaultValue={field('resultsVisibility')}
            error={error('resultsVisibility')}
          />
          <TextField
            name="closesAt"
            type="datetime-local"
            label={t('fields.closesAt')}
            hint={t('fields.closesAtHint')}
            defaultValue={field('closesAt')}
            error={error('closesAt')}
          />
        </div>
      </Section>

      <Section
        id="sec-questionario"
        title={t('sections.questions')}
        hint={t('fields.questionHint')}
      >
        <ol className="flex flex-col gap-5">
          {Array.from({ length: QUESTION_ROWS }, (_, i) => {
            const name = (key: string) => `q.${i}.${key}`;
            const legendId = `pergunta-${i}`;
            return (
              <li key={i}>
                <fieldset
                  aria-labelledby={legendId}
                  className="flex flex-col gap-3 rounded-md border border-line p-4"
                >
                  <legend id={legendId} className="px-1 font-heading text-h6 text-fg">
                    {t('fields.question', { n: i + 1 })}
                  </legend>
                  <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                    <SelectField
                      name={name('kind')}
                      label={t('fields.kind')}
                      options={CONSULTATION_QUESTION_KINDS.map((k) => ({
                        value: k,
                        label: t(`kinds.${k}`),
                      }))}
                      defaultValue={field(name('kind'))}
                      error={error(name('kind'))}
                    />
                    <TextField
                      name={name('prompt')}
                      label={t('fields.prompt')}
                      defaultValue={field(name('prompt'))}
                      maxLength={CONSULTATION_PROMPT_MAX}
                      error={error(name('prompt'))}
                    />
                  </div>
                  <label className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
                    <input
                      type="checkbox"
                      name={name('required')}
                      defaultChecked={field(name('required')) !== 'false'}
                      className="size-6 accent-brand"
                    />
                    {t('fields.required')}
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextAreaField
                      name={name('options')}
                      label={t('fields.options')}
                      defaultValue={field(name('options'))}
                      rows={4}
                      error={error(name('options'))}
                    />
                    <div className="flex flex-col gap-3">
                      <TextField
                        name={name('maxChoices')}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={CONSULTATION_OPTIONS_MAX}
                        label={t('fields.maxChoices')}
                        defaultValue={field(name('maxChoices'))}
                        error={error(name('maxChoices'))}
                      />
                      <TextField
                        name={name('scaleMinLabel')}
                        label={t('fields.scaleMinLabel')}
                        defaultValue={field(name('scaleMinLabel'))}
                        maxLength={CONSULTATION_SCALE_LABEL_MAX}
                        error={error(name('scaleMinLabel'))}
                      />
                      <TextField
                        name={name('scaleMaxLabel')}
                        label={t('fields.scaleMaxLabel')}
                        defaultValue={field(name('scaleMaxLabel'))}
                        maxLength={CONSULTATION_SCALE_LABEL_MAX}
                        error={error(name('scaleMaxLabel'))}
                      />
                    </div>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
      </Section>

      <div>
        <SubmitButton
          label={consultation ? tPolls('save') : tPolls('create')}
          pending={consultation ? tPolls('saving') : tPolls('creating')}
        />
      </div>
    </form>
  );
}
