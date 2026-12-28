'use client';

import { accentTones, tokens } from '@republica/design-system';
import { FormMessage, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import type { ConsoleOrganization } from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState, useState, type CSSProperties } from 'react';
import type { ConsoleAction, ConsoleFormState } from '@/lib/console/state';

const COLOR = /^#[0-9a-f]{6}$/i;

/**
 * Perfil público da organização (3B.3b): sigla, descrição, cor, contacto e site. O nome e o
 * tipo ficam como foram verificados. A pré-visualização mostra os tons que a plataforma usa
 * de facto (`accentTones`, WCAG AA nos dois temas).
 */
export function ProfileForm({
  org,
  action,
  readOnly,
}: {
  org: ConsoleOrganization;
  action: ConsoleAction;
  readOnly: boolean;
}) {
  const t = useTranslations('console');
  const [state, formAction] = useActionState(action, {} as ConsoleFormState);
  const value = (field: keyof ConsoleOrganization) =>
    state.values?.[field] ?? (org[field] === null ? '' : String(org[field]));
  const error = (field: string) => {
    const key = state.fields?.[field];
    return key && t.has(`errors.${key}`) ? t(`errors.${key}`) : undefined;
  };
  const general = state.error && t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : null;

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="slug" value={org.slug} />
      {general && <FormMessage tone="error">{general}</FormMessage>}
      {state.done && <FormMessage tone="success">{t('profile.saved')}</FormMessage>}

      <fieldset disabled={readOnly} className="flex flex-col gap-6">
        <section
          aria-labelledby="sec-perfil"
          className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
        >
          <h2 id="sec-perfil" className="font-heading text-h5 text-fg">
            {t('profile.sections.identity')}
          </h2>
          <div className="flex flex-col gap-1">
            <p className="text-body-sm font-semibold text-fg">{t('profile.name')}</p>
            <p className="text-body text-fg-muted">{org.name}</p>
          </div>
          <TextField
            name="acronym"
            label={t('profile.fields.acronym')}
            defaultValue={value('acronym')}
            maxLength={20}
            autoComplete="off"
            error={error('acronym')}
          />
          <TextAreaField
            name="description"
            label={t('profile.fields.description')}
            defaultValue={value('description')}
            maxLength={2000}
            rows={5}
            error={error('description')}
          />
        </section>

        <section
          aria-labelledby="sec-cor"
          className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
        >
          <h2 id="sec-cor" className="font-heading text-h5 text-fg">
            {t('profile.sections.color')}
          </h2>
          <ColorField
            initial={value('accentColor')}
            name={org.acronym ?? org.name}
            error={error('accentColor')}
          />
        </section>

        <section
          aria-labelledby="sec-contactos"
          className="flex flex-col gap-4 rounded-lg border border-line bg-card p-5"
        >
          <h2 id="sec-contactos" className="font-heading text-h5 text-fg">
            {t('profile.sections.contacts')}
          </h2>
          <TextField
            name="contactEmail"
            type="email"
            label={t('profile.fields.contactEmail')}
            defaultValue={value('contactEmail')}
            maxLength={200}
            autoComplete="off"
            error={error('contactEmail')}
          />
          <TextField
            name="website"
            type="url"
            label={t('profile.fields.website')}
            hint={t('profile.fields.websiteHint')}
            defaultValue={value('website')}
            maxLength={300}
            autoComplete="off"
            error={error('website')}
          />
        </section>

        {!readOnly && (
          <div>
            <SubmitButton label={t('profile.save')} pending={t('profile.saving')} />
          </div>
        )}
      </fieldset>
    </form>
  );
}

/**
 * Cor em texto (#RRGGBB) e no seletor do sistema, com a pré-visualização. Fica dentro do
 * formulário: remonta a cada envio, com o valor enviado ou o guardado.
 */
function ColorField({
  initial,
  name,
  error,
}: {
  initial: string;
  name: string;
  error: string | undefined;
}) {
  const t = useTranslations('console.profile.fields');
  const [color, setColor] = useState(initial);
  const valid = COLOR.test(color.trim());
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <TextField
            name="accentColor"
            label={t('accentColor')}
            hint={t('accentColorHint')}
            value={color}
            onChange={(e) => setColor(e.target.value)}
            maxLength={7}
            autoComplete="off"
            spellCheck={false}
            error={error}
          />
        </div>
        <input
          type="color"
          aria-label={t('picker')}
          value={valid ? color.trim().toLowerCase() : '#000000'}
          onChange={(e) => setColor(e.target.value.toUpperCase())}
          className="h-11 w-14 cursor-pointer rounded-md border border-line bg-canvas p-1"
        />
      </div>
      <AccentPreview color={color.trim()} name={name} />
    </>
  );
}

/** Os tons da cor nos dois temas, sobre os fundos reais da plataforma. */
function AccentPreview({ color, name }: { color: string; name: string }) {
  const t = useTranslations('console.profile.preview');
  if (!COLOR.test(color)) {
    return <p className="text-body-sm text-fg-muted">{t('none')}</p>;
  }
  const tones = accentTones(color);
  const themes = [
    {
      key: 'light',
      bg: tokens.color.light['bg-primary'],
      fg: tokens.color.light['text-primary'],
      text: tones.text.light,
    },
    {
      key: 'dark',
      bg: tokens.color.dark['bg-primary'],
      fg: tokens.color.dark['text-primary'],
      text: tones.text.dark,
    },
  ] as const;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-sm font-semibold text-fg">{t('title')}</p>
      <p className="text-caption text-fg-muted">{t('hint')}</p>
      <div className="grid gap-3 tablet:grid-cols-2">
        {themes.map((theme) => (
          <div
            key={theme.key}
            className="flex flex-col gap-3 rounded-md border border-line p-4"
            style={{ background: theme.bg, color: theme.fg } as CSSProperties}
          >
            <p className="text-caption">{t(theme.key)}</p>
            <p className="font-heading text-h6 font-semibold" style={{ color: theme.text }}>
              {name}
            </p>
            <p className="text-body-sm underline" style={{ color: theme.text }}>
              {t('link')}
            </p>
            <p
              className="rounded-md px-3 py-2 text-body-sm font-semibold"
              style={{ background: tones.fill, color: tones.onFill }}
            >
              {t('band')}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
