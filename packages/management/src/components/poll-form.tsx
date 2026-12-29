'use client';

import {
  POLL_AUDIENCES,
  POLL_DESCRIPTION_MAX,
  POLL_OPTIONS_MAX,
  POLL_QUESTION_MAX,
  POLL_RESULTS_VISIBILITIES,
  POLL_VISIBILITIES,
  type AdminPoll,
} from '@republica/validation';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorAction, EditorState } from '../form';
import { pollToFields } from '../polls/form';
import { EditorError, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';

/** De quem é: a plataforma (para qualquer conta e pública) ou uma organização (3B.7). */
export type ParticipationOwner = 'platform' | 'organization';

/**
 * Criar ou editar o rascunho de uma sondagem. As opções escrevem-se uma por linha; a data
 * de fecho na hora de Cabo Verde. Depois de publicada, a sondagem já não se edita. Nas de uma
 * organização escolhe-se quem responde e quem a vê; as da plataforma são de todos.
 */
export function PollForm({
  poll,
  action,
  owner,
  hidden,
}: {
  poll: AdminPoll | null;
  /** Criar ou guardar (cada painel passa a sua Server Action). */
  action: EditorAction;
  owner: ParticipationOwner;
  /** Campos que a Server Action do painel precisa (ex.: a organização). */
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.polls');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, value, general } = useEditor(state);
  const saved = pollToFields(poll);
  const field = (name: string) => value(name, saved[name]);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <HiddenFields fields={hidden} />
      {poll && <input type="hidden" name="id" value={poll.id} />}
      <EditorError message={general} />

      <Section id="sec-pergunta" title={t('sections.question')}>
        <TextField
          name="question"
          label={t('fields.question')}
          defaultValue={field('question')}
          maxLength={POLL_QUESTION_MAX}
          required
          error={error('question')}
        />
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description')}
          maxLength={POLL_DESCRIPTION_MAX}
          rows={3}
          error={error('description')}
        />
        <TextAreaField
          name="options"
          label={t('fields.options')}
          hint={t('fields.optionsHint')}
          defaultValue={field('options')}
          rows={5}
          required
          error={error('options')}
        />
      </Section>

      <Section
        id="sec-regras"
        title={t('sections.rules')}
        {...(owner === 'platform' && { hint: t('fields.platformNote') })}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {owner === 'organization' && (
            <>
              <SelectField
                name="audience"
                label={t('fields.audience')}
                options={POLL_AUDIENCES.map((a) => ({ value: a, label: t(`audience.${a}`) }))}
                defaultValue={field('audience')}
                error={error('audience')}
              />
              <SelectField
                name="visibility"
                label={t('fields.visibility')}
                options={POLL_VISIBILITIES.map((v) => ({ value: v, label: t(`visibility.${v}`) }))}
                defaultValue={field('visibility')}
                error={error('visibility')}
              />
            </>
          )}
          <TextField
            name="maxChoices"
            type="number"
            inputMode="numeric"
            min={1}
            max={POLL_OPTIONS_MAX}
            label={t('fields.maxChoices')}
            hint={t('fields.maxChoicesHint')}
            defaultValue={field('maxChoices')}
            error={error('maxChoices')}
          />
          <SelectField
            name="resultsVisibility"
            label={t('fields.resultsVisibility')}
            options={POLL_RESULTS_VISIBILITIES.map((v) => ({
              value: v,
              label: t(`resultsVisibility.${v}`),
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

      <div>
        <SubmitButton
          label={poll ? t('save') : t('create')}
          pending={poll ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
