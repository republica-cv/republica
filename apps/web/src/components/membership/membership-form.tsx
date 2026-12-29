'use client';

import { FormMessage, SubmitButton } from '@republica/ui';
import { MEMBERSHIP_TEXT_VERSION, type OrganizationKind } from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import {
  followAction,
  requestFiliationAction,
  type FiliationFormState,
  type FollowFormState,
} from '@/lib/membership/actions';

export interface RegionOption {
  name: string;
  municipalities: { slug: string; name: string }[];
}

/** A organização dos formulários: o slug, o nome (nos textos) e o tipo (partido ou não). */
export interface FormOrganization {
  slug: string;
  name: string;
  kind: OrganizationKind;
  /** O Movimento Libertário: os princípios têm texto e versão na plataforma. */
  first: boolean;
}

const selectClass =
  'min-h-11 rounded-md border border-line bg-canvas px-3 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

/** Caixa de consentimento com erro ligado por aria-describedby. */
function Consent({
  id,
  name,
  label,
  error,
  checked,
}: {
  id: string;
  name: string;
  label: string;
  error?: string | undefined;
  checked: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          required
          defaultChecked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erro` : undefined}
          className="mt-1 size-6 shrink-0 accent-primary"
        />
        <label htmlFor={id} className="text-body-sm text-fg">
          {label}
        </label>
      </div>
      {error && (
        <p id={`${id}-erro`} className="ml-8 text-caption font-semibold text-negative">
          {error}
        </p>
      )}
    </div>
  );
}

/** Seguir (simpatizante): só o consentimento para esta organização; é imediato. */
export function FollowForm({ organization }: { organization: FormOrganization }) {
  const t = useTranslations('membership');
  const locale = useLocale();
  const [state, action] = useActionState(followAction, {} as FollowFormState);
  const consentError = state.error === 'consentRequired' ? t('errors.consentRequired') : undefined;

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={organization.slug} />
      {state.error && state.error !== 'consentRequired' && (
        <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>
      )}
      <Consent
        id="seguir-consentimento"
        name="consentData"
        label={t('follow.consent', { organization: organization.name })}
        error={consentError}
        checked={false}
      />
      <div>
        <SubmitButton label={t('follow.submit')} pending={t('follow.pending')} />
      </div>
    </form>
  );
}

/**
 * Pedido de filiação: concelho (por ilha) ou país da diáspora, princípios e consentimento;
 * nos partidos, também a declaração de nacionalidade e idade (art. 13.º da Lei n.º 102/V/99).
 */
export function FiliationForm({
  organization,
  regions,
  countries,
}: {
  organization: FormOrganization;
  regions: RegionOption[];
  countries: { code: string; name: string }[];
}) {
  const t = useTranslations('membership');
  const locale = useLocale();
  const [state, action] = useActionState(requestFiliationAction, {} as FiliationFormState);
  const [where, setWhere] = useState<'cv' | 'diaspora'>(state.values?.where ?? 'cv');
  const values = state.values;
  const error = (key: string | undefined) => (key ? t(`errors.${key}`) : undefined);
  const territoryError = error(state.fields?.territory);
  const party = organization.kind === 'party';

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={organization.slug} />
      <input type="hidden" name="kind" value={organization.kind} />
      {state.error && <FormMessage tone="error">{error(state.error)}</FormMessage>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-body-sm font-semibold text-fg">{t('form.where')}</legend>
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
              {value === 'cv' ? t('form.inCv') : t('form.diaspora')}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1">
        {where === 'cv' ? (
          <>
            <label htmlFor="campo-municipality" className="text-body-sm font-semibold text-fg">
              {t('form.municipality')}
            </label>
            <select
              id="campo-municipality"
              name="municipality"
              defaultValue={values?.municipality ?? ''}
              aria-invalid={territoryError ? true : undefined}
              aria-describedby={territoryError ? 'campo-territory-erro' : undefined}
              className={selectClass}
            >
              <option value="" disabled>
                {t('form.chooseMunicipality')}
              </option>
              {regions.map((region) => (
                <optgroup key={region.name} label={region.name}>
                  {region.municipalities.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      {m.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </>
        ) : (
          <>
            <label htmlFor="campo-diasporaCountry" className="text-body-sm font-semibold text-fg">
              {t('form.country')}
            </label>
            <select
              id="campo-diasporaCountry"
              name="diasporaCountry"
              defaultValue={values?.diasporaCountry ?? ''}
              aria-invalid={territoryError ? true : undefined}
              aria-describedby={territoryError ? 'campo-territory-erro' : undefined}
              className={selectClass}
            >
              <option value="" disabled>
                {t('form.chooseCountry')}
              </option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </>
        )}
        {territoryError && (
          <p id="campo-territory-erro" className="text-caption font-semibold text-negative">
            {territoryError}
          </p>
        )}
      </div>

      {party && (
        <Consent
          id="campo-partyDeclaration"
          name="partyDeclaration"
          label={t('form.partyDeclaration')}
          error={error(state.fields?.partyDeclaration)}
          checked={values?.partyDeclaration ?? false}
        />
      )}
      <Consent
        id="campo-acceptPrinciples"
        name="acceptPrinciples"
        label={
          organization.first
            ? t('form.principles', { version: MEMBERSHIP_TEXT_VERSION })
            : t('form.principlesOther', { organization: organization.name })
        }
        error={error(state.fields?.acceptPrinciples)}
        checked={values?.acceptPrinciples ?? false}
      />
      <Consent
        id="campo-consentData"
        name="consentData"
        label={t('form.consent', { organization: organization.name })}
        error={error(state.fields?.consentData)}
        checked={values?.consentData ?? false}
      />
      <div>
        <SubmitButton label={t('form.submit')} pending={t('form.pending')} />
      </div>
    </form>
  );
}
