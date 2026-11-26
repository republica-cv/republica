'use client';

import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  OPPORTUNITY_DESCRIPTION_MAX,
  OPPORTUNITY_SPOTS_MAX,
  OPPORTUNITY_TITLE_MAX,
  VOLUNTEER_AREAS,
  VOLUNTEER_AVAILABILITIES,
  type AdminOpportunity,
  type Territory,
} from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState, useId } from 'react';
import type { EditorState } from '@/lib/cms/form';
import { createOpportunityAction, updateOpportunityAction } from '@/lib/volunteering/actions';
import { EditorError, Section, useEditor } from './editor/shared';

/** Valores do formulário a partir da oportunidade guardada. */
function toFields(o: AdminOpportunity | null): Record<string, string> {
  return {
    title: o?.title ?? '',
    description: o?.description ?? '',
    areas: o?.areas.join(',') ?? '',
    skills: o?.skills.join(', ') ?? '',
    availability: o?.availability.join(',') ?? '',
    remote: o?.remote ? 'on' : '',
    municipality: o?.municipality?.slug ?? '',
    spots: o?.spots === null || !o ? '' : String(o.spots),
    startsOn: o?.startsOn ?? '',
    endsOn: o?.endsOn ?? '',
  };
}

/** Caixas de escolha em grupo (legenda e erro ligados). */
function Checks({
  name,
  legend,
  options,
  checked,
  error,
}: {
  name: string;
  legend: string;
  options: { value: string; label: string }[];
  checked: string[];
  error: string | undefined;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={error ? `${id}-erro` : undefined}>
      <legend className="text-body-sm font-semibold text-fg">{legend}</legend>
      <div className="grid gap-x-6 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={checked.includes(o.value)}
              className="size-5 accent-primary"
            />
            {o.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-erro`} className="text-caption font-semibold text-negative">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * Criar ou editar uma oportunidade de voluntariado. Áreas, competências e disponibilidade
 * servem para a sugerir a quem combina; o concelho tem de estar no território de quem gere.
 */
export function OpportunityForm({
  opportunity,
  territory,
}: {
  opportunity: AdminOpportunity | null;
  territory: Territory;
}) {
  const t = useTranslations('admin.volunteering');
  const tv = useTranslations('volunteering');
  const [state, formAction] = useActionState(
    opportunity ? updateOpportunityAction : createOpportunityAction,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state);
  const saved = toFields(opportunity);
  const field = (name: string) => value(name, saved[name]);
  const split = (name: string) => field(name).split(',').filter(Boolean);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      {opportunity && <input type="hidden" name="id" value={opportunity.id} />}
      <EditorError message={general} />

      <Section id="sec-oportunidade" title={t('sections.opportunity')}>
        <TextField
          name="title"
          label={t('fields.title')}
          defaultValue={field('title')}
          maxLength={OPPORTUNITY_TITLE_MAX}
          required
          error={error('title')}
        />
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description')}
          maxLength={OPPORTUNITY_DESCRIPTION_MAX}
          rows={5}
          required
          error={error('description')}
        />
      </Section>

      <Section id="sec-perfil" title={t('sections.match')} hint={t('sections.matchHint')}>
        <Checks
          name="areas"
          legend={t('fields.areas')}
          options={VOLUNTEER_AREAS.map((a) => ({ value: a, label: tv(`areas.${a}`) }))}
          checked={split('areas')}
          error={error('areas')}
        />
        <TextField
          name="skills"
          label={t('fields.skills')}
          hint={t('fields.skillsHint')}
          defaultValue={field('skills')}
          error={error('skills')}
        />
        <Checks
          name="availability"
          legend={t('fields.availability')}
          options={VOLUNTEER_AVAILABILITIES.map((a) => ({
            value: a,
            label: tv(`availability.${a}`),
          }))}
          checked={split('availability')}
          error={error('availability')}
        />
      </Section>

      <Section id="sec-onde" title={t('sections.where')} hint={t('sections.whereHint')}>
        <SelectField
          name="municipality"
          label={t('fields.municipality')}
          placeholder={t('fields.noMunicipality')}
          options={territory.regions.map((r) => ({
            group: r.name,
            options: r.municipalities.map((m) => ({ value: m.slug, label: m.name })),
          }))}
          defaultValue={field('municipality')}
          error={error('municipality')}
        />
        <label className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
          <input
            type="checkbox"
            name="remote"
            defaultChecked={field('remote') === 'on'}
            className="size-5 accent-primary"
          />
          {t('fields.remote')}
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            name="spots"
            type="number"
            inputMode="numeric"
            min={1}
            max={OPPORTUNITY_SPOTS_MAX}
            label={t('fields.spots')}
            defaultValue={field('spots')}
            error={error('spots')}
          />
          <TextField
            name="startsOn"
            type="date"
            label={t('fields.startsOn')}
            defaultValue={field('startsOn')}
            error={error('startsOn')}
          />
          <TextField
            name="endsOn"
            type="date"
            label={t('fields.endsOn')}
            defaultValue={field('endsOn')}
            error={error('endsOn')}
          />
        </div>
      </Section>

      <div>
        <SubmitButton
          label={opportunity ? t('save') : t('create')}
          pending={opportunity ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
