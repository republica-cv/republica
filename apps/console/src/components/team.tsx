'use client';

import { Button, FormMessage, SelectField, SubmitButton, TextField } from '@republica/ui';
import { ORGANIZATION_TEAM_ROLES, type Territory } from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import type { ConsoleAction, ConsoleFormState } from '@/lib/console/state';

/**
 * Dar um papel na organização a uma conta já confirmada, pelo email. A coordenação leva o
 * território (3B.8c-4): uma ilha (coordenação de ilha) ou um concelho (de concelho).
 */
export function AddTeamMemberForm({
  slug,
  action,
  territory,
}: {
  slug: string;
  action: ConsoleAction;
  territory: Territory;
}) {
  const t = useTranslations('console');
  const [state, formAction] = useActionState(action, {} as ConsoleFormState);
  const error = (field: string) => {
    const key = state.fields?.[field];
    return key && t.has(`errors.${key}`) ? t(`errors.${key}`) : undefined;
  };
  const general = state.error && t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : null;

  return (
    <section
      aria-labelledby="sec-dar-papel"
      className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
    >
      <header className="flex flex-col gap-1">
        <h2 id="sec-dar-papel" className="font-heading text-h5 text-fg">
          {t('team.add.title')}
        </h2>
        <p className="text-caption text-fg-muted">{t('team.add.hint')}</p>
      </header>
      {general && <FormMessage tone="error">{general}</FormMessage>}
      {state.done && <FormMessage tone="success">{t('team.add.done')}</FormMessage>}
      <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="slug" value={slug} />
        <TextField
          name="email"
          type="email"
          label={t('team.add.email')}
          defaultValue={state.done ? '' : (state.values?.email ?? '')}
          maxLength={200}
          autoComplete="off"
          required
          error={error('email')}
        />
        <SelectField
          name="role"
          label={t('team.add.role')}
          options={ORGANIZATION_TEAM_ROLES.map((role) => ({
            value: role,
            label: t(`team.roles.${role}`),
          }))}
          defaultValue={state.done ? 'EDITOR' : (state.values?.role ?? 'EDITOR')}
          required
          error={error('role')}
        />
        <SelectField
          name="territory"
          label={t('team.add.territory')}
          hint={t('team.add.territoryHint')}
          placeholder={t('team.add.noTerritory')}
          options={[
            {
              group: t('team.add.islands'),
              options: territory.regions.map((r) => ({ value: `region:${r.slug}`, label: r.name })),
            },
            ...territory.regions.map((r) => ({
              group: r.name,
              options: r.municipalities.map((m) => ({
                value: `municipality:${m.slug}`,
                label: m.name,
              })),
            })),
          ]}
          defaultValue={state.done ? '' : (state.values?.territory ?? '')}
          error={error('territory')}
        />
        <div>
          <SubmitButton label={t('team.add.submit')} pending={t('team.add.pending')} />
        </div>
      </form>
    </section>
  );
}

function RemoveButton({ label, aria }: { label: string; aria: string }) {
  const t = useTranslations('console.team');
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant="secondary" aria-label={aria} disabled={pending}>
      {pending ? t('removing') : label}
    </Button>
  );
}

/** Retirar um papel (a API nunca deixa sair a última pessoa da direção). */
export function RemoveGrantForm({
  slug,
  grantId,
  self,
  label,
  action,
}: {
  slug: string;
  grantId: string;
  self: boolean;
  /** Texto completo para leitores de ecrã («Retirar o papel X a Y»). */
  label: string;
  action: ConsoleAction;
}) {
  const t = useTranslations('console');
  const [state, formAction] = useActionState(action, {} as ConsoleFormState);
  const message = state.error && t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : null;
  return (
    <form action={formAction} className="flex flex-col items-end gap-2">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="grantId" value={grantId} />
      {self && <input type="hidden" name="self" value="1" />}
      <RemoveButton label={t('team.remove')} aria={label} />
      {message && <FormMessage tone="error">{message}</FormMessage>}
    </form>
  );
}
