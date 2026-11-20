'use client';

import { FormMessage, SubmitButton } from '@republica/ui';
import { MEMBERSHIP_TEXT_VERSION } from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState, useState } from 'react';
import { requestMembershipAction, type MembershipFormState } from '@/lib/membership/actions';

export interface RegionOption {
  name: string;
  municipalities: { slug: string; name: string }[];
}

const selectClass =
  'min-h-11 rounded-md border border-line bg-canvas px-3 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

/** Caixa de consentimento com erro ligado por aria-describedby. */
function Consent({
  name,
  label,
  error,
  checked,
}: {
  name: string;
  label: string;
  error?: string | undefined;
  checked: boolean;
}) {
  const id = `campo-${name}`;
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
          className="mt-1 size-5 shrink-0 accent-primary"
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

/** Pedido de adesão: concelho (por ilha) ou país da diáspora, princípios e consentimento. */
export function MembershipForm({
  regions,
  countries,
}: {
  regions: RegionOption[];
  countries: { code: string; name: string }[];
}) {
  const t = useTranslations('membership');
  const locale = useLocale();
  const [state, action] = useActionState(requestMembershipAction, {} as MembershipFormState);
  const [where, setWhere] = useState<'cv' | 'diaspora'>(state.values?.where ?? 'cv');
  const values = state.values;
  const error = (key: string | undefined) => (key ? t(`errors.${key}`) : undefined);
  const territoryError = error(state.fields?.territory);

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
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

      <Consent
        name="acceptPrinciples"
        label={t('form.principles', { version: MEMBERSHIP_TEXT_VERSION })}
        error={error(state.fields?.acceptPrinciples)}
        checked={values?.acceptPrinciples ?? false}
      />
      <Consent
        name="consentData"
        label={t('form.consent')}
        error={error(state.fields?.consentData)}
        checked={values?.consentData ?? false}
      />
      <div>
        <SubmitButton label={t('form.submit')} pending={t('form.pending')} />
      </div>
    </form>
  );
}
