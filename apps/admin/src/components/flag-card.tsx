'use client';

import { FormMessage, SubmitButton, TextField } from '@republica/ui';
import {
  APP_ENVIRONMENTS,
  PLATFORMS,
  ROLES,
  type AdminFlag,
  type FlagRules,
} from '@republica/validation';
import { useFormatter, useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { updateFlagAction } from '@/lib/flags/actions';
import type { FlagFormState, FlagFormValues } from '@/lib/flags/form';

const INITIAL: FlagFormState = { status: 'idle' };

/** Grupo de caixas (uma regra). Nada marcado = sem esta regra. */
function CheckboxGroup({
  flagKey,
  name,
  legend,
  options,
  checked,
}: {
  flagKey: string;
  name: 'environments' | 'platforms' | 'roles';
  legend: string;
  options: readonly { value: string; label: string }[];
  checked: readonly string[];
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-body-sm font-semibold text-fg">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {options.map(({ value, label }) => {
          const id = `${flagKey}-${name}-${value}`;
          return (
            <label
              key={value}
              htmlFor={id}
              className="flex min-h-11 items-center gap-2 text-body-sm"
            >
              <input
                id={id}
                type="checkbox"
                name={name}
                value={value}
                defaultChecked={checked.includes(value)}
                className="size-5 accent-primary"
              />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Uma flag: estado, resumo das regras e formulário para as mudar. */
export function FlagCard({ flag }: { flag: AdminFlag }) {
  const t = useTranslations('admin.flags');
  const tRole = useTranslations('account.role');
  const format = useFormatter();
  const [state, action] = useActionState(updateFlagAction, INITIAL);
  // Campos não controlados (funciona sem JavaScript). Se a gravação falhar, o formulário
  // volta a montar com o que se enviou; senão, com o que ficou guardado.
  const values: FlagFormValues = state.values ?? {
    enabled: flag.enabled,
    environments: flag.rules.environments ?? [],
    platforms: flag.rules.platforms ?? [],
    roles: flag.rules.roles ?? [],
    percentage: flag.rules.percentage?.toString() ?? '',
  };

  const summary = (rules: FlagRules) => {
    const parts = [
      rules.environments?.map((e) => t(`environment.${e}`)).join(', '),
      rules.platforms?.map((p) => t(`platform.${p}`)).join(', '),
      rules.roles?.map((r) => tRole(r)).join(', '),
      rules.percentage !== undefined && t('percentageValue', { value: rules.percentage }),
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : t('everyone');
  };
  const headingId = `flag-${flag.key}`;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={headingId} className="font-heading text-h5 break-words text-fg">
            {flag.description}
          </h2>
          <p className="text-caption text-fg-muted">
            <code>{flag.key}</code> ·{' '}
            {t('updated', {
              date: format.dateTime(new Date(flag.updatedAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })}
          </p>
        </div>
        <p
          className={
            flag.enabled
              ? 'rounded-full bg-positive/10 px-3 py-1 text-caption font-semibold text-positive'
              : 'rounded-full bg-fg/8 px-3 py-1 text-caption font-semibold text-fg-muted'
          }
        >
          {flag.enabled ? t('on') : t('off')}
        </p>
      </header>
      <p className="text-body-sm text-fg">
        <span className="font-semibold">{t('appliesTo')}</span> {summary(flag.rules)}
      </p>

      <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-4">
        <input type="hidden" name="key" value={flag.key} />
        {state.status === 'saved' && (
          <FormMessage key={state.attempt} tone="success">
            {t('saved')}
          </FormMessage>
        )}
        {state.status === 'error' && state.error && (
          <FormMessage key={state.attempt} tone="error">
            {t(`errors.${state.error}`)}
          </FormMessage>
        )}
        <label
          htmlFor={`${flag.key}-enabled`}
          className="flex min-h-11 items-center gap-3 text-body font-semibold"
        >
          <input
            id={`${flag.key}-enabled`}
            type="checkbox"
            name="enabled"
            defaultChecked={values.enabled}
            aria-describedby={`${flag.key}-enabled-dica`}
            className="size-5 accent-primary"
          />
          {t('enabled')}
        </label>
        <p id={`${flag.key}-enabled-dica`} className="-mt-3 text-caption text-fg-muted">
          {t('enabledHint')}
        </p>

        <details open={state.status === 'error'} className="rounded-md border border-line p-4">
          <summary className="min-h-11 cursor-pointer content-center text-body-sm font-semibold">
            {t('rules')}
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <p className="text-caption text-fg-muted">{t('rulesHint')}</p>
            <CheckboxGroup
              flagKey={flag.key}
              name="environments"
              legend={t('environments')}
              options={APP_ENVIRONMENTS.map((value) => ({
                value,
                label: t(`environment.${value}`),
              }))}
              checked={values.environments}
            />
            <CheckboxGroup
              flagKey={flag.key}
              name="platforms"
              legend={t('platforms')}
              options={PLATFORMS.map((value) => ({ value, label: t(`platform.${value}`) }))}
              checked={values.platforms}
            />
            <CheckboxGroup
              flagKey={flag.key}
              name="roles"
              legend={t('roles')}
              options={ROLES.map((value) => ({ value, label: tRole(value) }))}
              checked={values.roles}
            />
            <TextField
              id={`${flag.key}-percentage`}
              name="percentage"
              label={t('percentage')}
              hint={t('percentageHint')}
              inputMode="numeric"
              defaultValue={values.percentage}
            />
          </div>
        </details>

        <div>
          <SubmitButton label={t('save')} pending={t('saving')} />
        </div>
      </form>
    </section>
  );
}
