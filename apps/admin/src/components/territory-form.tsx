'use client';

import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  TERRITORY_DESCRIPTION_MAX,
  TERRITORY_EMAIL_MAX,
  TERRITORY_NAME_MAX,
  type AdminChapter,
  type AdminCommunity,
  type Territory,
} from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorState } from '@/lib/cms/form';
import {
  createChapterAction,
  createCommunityAction,
  updateChapterAction,
  updateCommunityAction,
} from '@/lib/territory/actions';
import { EditorError, Section, useEditor } from './editor/shared';

type Props =
  | {
      kind: 'chapter';
      unit: AdminChapter | null;
      /** Ilhas e concelhos onde esta conta pode criar (o território inteiro na equipa nacional). */
      territory: Territory;
    }
  | {
      kind: 'community';
      unit: AdminCommunity | null;
      /** Países da diáspora, com o nome já na língua do painel. */
      countries: { code: string; name: string }[];
    };

function toFields(props: Props): Record<string, string> {
  const u = props.unit;
  return {
    name: u?.name ?? '',
    description: u?.description ?? '',
    email: u?.email ?? '',
    functions: u?.functions.join(', ') ?? '',
    municipality: props.kind === 'chapter' ? (props.unit?.municipality.slug ?? '') : '',
    country: props.kind === 'community' ? (props.unit?.country ?? '') : '',
  };
}

const ACTIONS = {
  chapter: { create: createChapterAction, update: updateChapterAction },
  community: { create: createCommunityAction, update: updateCommunityAction },
};

/**
 * Criar ou editar um núcleo local ou uma comunidade da diáspora (3.3c). Sem pessoas: o
 * nome do núcleo, as funções da equipa (nunca nomes) e um email genérico.
 */
export function TerritoryForm(props: Props) {
  const t = useTranslations('admin.territory');
  const { kind, unit } = props;
  const [state, formAction] = useActionState(
    unit ? ACTIONS[kind].update : ACTIONS[kind].create,
    {} as EditorState,
  );
  const { error, value, general } = useEditor(state);
  const saved = toFields(props);
  const field = (name: string) => value(name, saved[name]);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      {unit && <input type="hidden" name="id" value={unit.id} />}
      <EditorError message={general} />

      <Section id="sec-unidade" title={t(`sections.${kind}`)}>
        <TextField
          name="name"
          label={t('fields.name')}
          defaultValue={field('name')}
          maxLength={TERRITORY_NAME_MAX}
          required
          error={error('name')}
        />
        {props.kind === 'chapter' ? (
          <SelectField
            name="municipality"
            label={t('fields.municipality')}
            placeholder={t('fields.choose')}
            options={props.territory.regions.map((r) => ({
              group: r.name,
              options: r.municipalities.map((m) => ({ value: m.slug, label: m.name })),
            }))}
            defaultValue={field('municipality')}
            required
            error={error('municipality')}
          />
        ) : (
          <SelectField
            name="country"
            label={t('fields.country')}
            placeholder={t('fields.choose')}
            options={props.countries.map((c) => ({ value: c.code, label: c.name }))}
            defaultValue={field('country')}
            required
            error={error('country')}
          />
        )}
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description')}
          maxLength={TERRITORY_DESCRIPTION_MAX}
          rows={4}
          error={error('description')}
        />
      </Section>

      <Section id="sec-equipa" title={t('sections.team')} hint={t('sections.teamHint')}>
        <TextField
          name="functions"
          label={t('fields.functions')}
          hint={t('fields.functionsHint')}
          defaultValue={field('functions')}
          error={error('functions')}
        />
        <TextField
          name="email"
          type="email"
          label={t(`fields.email.${kind}`)}
          hint={t('fields.emailHint')}
          defaultValue={field('email')}
          maxLength={TERRITORY_EMAIL_MAX}
          error={error('email')}
        />
      </Section>

      <div>
        <SubmitButton
          label={unit ? t('save') : t('create')}
          pending={unit ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
