'use client';

import { FormMessage, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  DEBATE_BODY_MAX,
  DEBATE_TITLE_MAX,
  GROUP_DESCRIPTION_MAX,
  GROUP_NAME_MAX,
} from '@republica/validation';
import { useLocale, useTranslations } from 'next-intl';
import { useActionState } from 'react';
import { createDebateAction, createGroupAction, type AgoraFormState } from '@/lib/agora/actions';

/** Abrir um debate (2.8b): título e texto simples, opcionalmente num grupo de que faço parte. */
export function DebateForm({ group }: { group: { id: string; name: string } | null }) {
  const t = useTranslations('agora');
  const locale = useLocale();
  const [state, action] = useActionState(createDebateAction, {} as AgoraFormState);
  const error = (key: string | undefined, max: number) =>
    key ? t(`errors.${key}`, { max }) : undefined;

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {group && <input type="hidden" name="groupId" value={group.id} />}
      {state.error && <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>}
      {group && <p className="text-body-sm text-fg">{t('form.inGroup', { name: group.name })}</p>}
      <TextField
        name="title"
        label={t('form.debateTitle')}
        hint={t('form.debateTitleHint', { max: DEBATE_TITLE_MAX })}
        maxLength={DEBATE_TITLE_MAX}
        defaultValue={state.values?.title}
        error={error(state.fields?.title, DEBATE_TITLE_MAX)}
        required
      />
      <TextAreaField
        name="body"
        label={t('form.body')}
        hint={t('form.bodyHint', { max: DEBATE_BODY_MAX })}
        rows={10}
        maxLength={DEBATE_BODY_MAX}
        defaultValue={state.values?.body}
        error={error(state.fields?.body, DEBATE_BODY_MAX)}
        required
      />
      <div>
        <SubmitButton label={t('form.submit')} pending={t('form.pending')} />
      </div>
    </form>
  );
}

/** Criar um grupo (2.8b): nome e descrição. Quem cria fica como dono. */
export function GroupForm() {
  const t = useTranslations('agora');
  const locale = useLocale();
  const [state, action] = useActionState(createGroupAction, {} as AgoraFormState);
  const error = (key: string | undefined, max: number) =>
    key ? t(`errors.${key}`, { max }) : undefined;

  return (
    <form key={state.attempt ?? 0} action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="locale" value={locale} />
      {state.error && <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>}
      <TextField
        name="name"
        label={t('form.groupName')}
        hint={t('form.groupNameHint', { max: GROUP_NAME_MAX })}
        maxLength={GROUP_NAME_MAX}
        defaultValue={state.values?.name}
        error={error(state.fields?.name, GROUP_NAME_MAX)}
        required
      />
      <TextAreaField
        name="description"
        label={t('form.description')}
        hint={t('form.descriptionHint', { max: GROUP_DESCRIPTION_MAX })}
        rows={5}
        maxLength={GROUP_DESCRIPTION_MAX}
        defaultValue={state.values?.description}
        error={error(state.fields?.description, GROUP_DESCRIPTION_MAX)}
        required
      />
      <div>
        <SubmitButton label={t('form.createSubmit')} pending={t('form.createPending')} />
      </div>
    </form>
  );
}
