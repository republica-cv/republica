'use client';

import { FormMessage, SubmitButton } from '@republica/ui';
import {
  VOLUNTEER_AREAS,
  VOLUNTEER_AVAILABILITIES,
  VOLUNTEER_NOTE_MAX,
  type VolunteerProfile,
} from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState, useId, useState } from 'react';
import {
  saveVolunteerAction,
  type ProfileFormState,
  type ProfileFormValues,
} from '@/lib/volunteering/actions';

export interface RegionOption {
  name: string;
  municipalities: { slug: string; name: string }[];
}

const fieldClass =
  'min-h-11 rounded-md border border-line bg-canvas px-3 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

function fromProfile(p: VolunteerProfile | null): ProfileFormValues {
  return {
    areas: p?.areas ?? [],
    availability: p?.availability ?? [],
    skills: p?.skills.join(', ') ?? '',
    remote: p?.remote ?? false,
    where: p?.diasporaCountry ? 'diaspora' : 'cv',
    municipality: p?.municipality?.slug ?? '',
    diasporaCountry: p?.diasporaCountry ?? '',
    note: p?.note ?? '',
    suggestions: p?.suggestions ?? true,
  };
}

/** Grupo de caixas de escolha com legenda, dica e erro ligados (WCAG 1.3.1, 3.3.1). */
function Choices({
  name,
  legend,
  hint,
  error,
  options,
  checked,
}: {
  name: string;
  legend: string;
  hint: string;
  error: string | undefined;
  options: { value: string; label: string }[];
  checked: string[];
}) {
  const id = useId();
  return (
    <fieldset
      className="flex flex-col gap-1"
      aria-describedby={`${id}-dica${error ? ` ${id}-erro` : ''}`}
    >
      <legend className="text-body-sm font-semibold text-fg">{legend}</legend>
      <p id={`${id}-dica`} className="text-caption text-fg-muted">
        {hint}
      </p>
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
 * O meu perfil de voluntário (2.10b): áreas, disponibilidade, competências, onde vivo
 * (concelho ou país da diáspora) e se quero avisos. Funciona sem JavaScript.
 */
export function VolunteerProfileForm({
  profile,
  regions,
  countries,
}: {
  profile: VolunteerProfile | null;
  regions: RegionOption[];
  countries: { code: string; name: string }[];
}) {
  const t = useTranslations('volunteering');
  const locale = useLocale();
  const [state, action] = useActionState(saveVolunteerAction, {} as ProfileFormState);
  const values = state.values ?? fromProfile(profile);
  const [where, setWhere] = useState(values.where);
  const error = (key: string | undefined) => (key ? t(`errors.${key}`) : undefined);
  const placeError = error(state.fields?.place);

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {state.error && <FormMessage tone="error">{error(state.error)}</FormMessage>}

      <Choices
        name="areas"
        legend={t('profile.areas')}
        hint={t('profile.areasHint')}
        error={error(state.fields?.areas)}
        options={VOLUNTEER_AREAS.map((a) => ({ value: a, label: t(`areas.${a}`) }))}
        checked={values.areas}
      />
      <Choices
        name="availability"
        legend={t('profile.availability')}
        hint={t('profile.availabilityHint')}
        error={error(state.fields?.availability)}
        options={VOLUNTEER_AVAILABILITIES.map((a) => ({ value: a, label: t(`availability.${a}`) }))}
        checked={values.availability}
      />

      <div className="flex flex-col gap-1">
        <label htmlFor="campo-skills" className="text-body-sm font-semibold text-fg">
          {t('profile.skills')}
        </label>
        <p id="campo-skills-dica" className="text-caption text-fg-muted">
          {t('profile.skillsHint')}
        </p>
        <input
          id="campo-skills"
          name="skills"
          defaultValue={values.skills}
          aria-describedby={`campo-skills-dica${state.fields?.skills ? ' campo-skills-erro' : ''}`}
          aria-invalid={state.fields?.skills ? true : undefined}
          className={fieldClass}
        />
        {state.fields?.skills && (
          <p id="campo-skills-erro" className="text-caption font-semibold text-negative">
            {error(state.fields.skills)}
          </p>
        )}
      </div>

      <label className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
        <input
          type="checkbox"
          name="remote"
          defaultChecked={values.remote}
          className="size-5 accent-primary"
        />
        {t('profile.remote')}
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-body-sm font-semibold text-fg">{t('profile.where')}</legend>
        <div className="flex flex-wrap gap-x-6">
          {(['cv', 'diaspora'] as const).map((value) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-body-sm">
              <input
                type="radio"
                name="where"
                value={value}
                checked={where === value}
                onChange={() => setWhere(value)}
                className="size-5 accent-primary"
              />
              {value === 'cv' ? t('profile.inCv') : t('profile.diaspora')}
            </label>
          ))}
        </div>
        <label
          htmlFor={where === 'cv' ? 'campo-municipality' : 'campo-diasporaCountry'}
          className="text-body-sm font-semibold text-fg"
        >
          {where === 'cv' ? t('profile.municipality') : t('profile.country')}
        </label>
        {where === 'cv' ? (
          <select
            id="campo-municipality"
            name="municipality"
            defaultValue={values.municipality}
            aria-invalid={placeError ? true : undefined}
            aria-describedby={placeError ? 'campo-place-erro' : undefined}
            className={fieldClass}
          >
            <option value="">{t('profile.chooseMunicipality')}</option>
            {regions.map((r) => (
              <optgroup key={r.name} label={r.name}>
                {r.municipalities.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : (
          <select
            id="campo-diasporaCountry"
            name="diasporaCountry"
            defaultValue={values.diasporaCountry}
            aria-invalid={placeError ? true : undefined}
            aria-describedby={placeError ? 'campo-place-erro' : undefined}
            className={fieldClass}
          >
            <option value="">{t('profile.chooseCountry')}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {placeError && (
          <p id="campo-place-erro" className="text-caption font-semibold text-negative">
            {placeError}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="campo-note" className="text-body-sm font-semibold text-fg">
          {t('profile.note')}
        </label>
        <p id="campo-note-dica" className="text-caption text-fg-muted">
          {t('profile.noteHint')}
        </p>
        <textarea
          id="campo-note"
          name="note"
          rows={3}
          maxLength={VOLUNTEER_NOTE_MAX}
          defaultValue={values.note}
          aria-describedby="campo-note-dica"
          className={`${fieldClass} py-2`}
        />
      </div>

      <label className="flex min-h-11 items-center gap-2 text-body-sm text-fg">
        <input
          type="checkbox"
          name="suggestions"
          defaultChecked={values.suggestions}
          className="size-5 accent-primary"
        />
        {t('profile.suggestions')}
      </label>

      <div>
        <SubmitButton label={t('profile.save')} pending={t('profile.saving')} />
      </div>
    </form>
  );
}
