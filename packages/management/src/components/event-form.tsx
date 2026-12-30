'use client';

import { SelectField, SubmitButton, TextAreaField, TextField } from '@republica/ui';
import {
  EVENT_ADDRESS_MAX,
  EVENT_CAPACITY_MAX,
  EVENT_DESCRIPTION_MAX,
  EVENT_FORMATS,
  EVENT_STREAM_URL_MAX,
  EVENT_SUMMARY_MAX,
  EVENT_TITLE_MAX,
  EVENT_VENUE_MAX,
  EVENT_AUDIENCES,
  POLL_VISIBILITIES,
  type AdminEvent,
  type Territory,
} from '@republica/validation';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';
import type { EditorAction, EditorState } from '../form';
import { EVENT_TIME_ZONES, eventToFields } from '../events/form';
import { EditorError, Section, useEditor } from './editor-shared';
import { HiddenFields } from './hidden-fields';
import type { ParticipationOwner } from './poll-form';

/**
 * Criar ou editar um evento (rascunho ou publicado). As horas escrevem-se na hora local do
 * evento (o fuso escolhido). Num evento publicado, mudar a hora ou o local avisa quem se
 * inscreveu. Nos de uma organização escolhe-se quem se inscreve e quem o vê (3B.8); os da
 * plataforma são de todos.
 */
export function EventForm({
  event,
  territory,
  action,
  owner,
  hidden,
}: {
  event: AdminEvent | null;
  territory: Territory;
  /** Criar ou guardar (cada painel passa a sua Server Action). */
  action: EditorAction;
  owner: ParticipationOwner;
  /** Campos que a Server Action do painel precisa (ex.: a organização). */
  hidden?: Record<string, string> | undefined;
}) {
  const t = useTranslations('admin.events');
  const [state, formAction] = useActionState(action, {} as EditorState);
  const { error, value, general } = useEditor(state);
  const saved = eventToFields(event);
  const field = (name: string) => value(name, saved[name]);

  return (
    <form key={state.attempt ?? 0} action={formAction} noValidate className="flex flex-col gap-6">
      <HiddenFields fields={hidden} />
      {event && <input type="hidden" name="id" value={event.id} />}
      <EditorError message={general} />

      <Section id="sec-evento" title={t('sections.event')}>
        <TextField
          name="title"
          label={t('fields.title')}
          defaultValue={field('title')}
          maxLength={EVENT_TITLE_MAX}
          required
          error={error('title')}
        />
        <TextField
          name="summary"
          label={t('fields.summary')}
          hint={t('fields.summaryHint')}
          defaultValue={field('summary')}
          maxLength={EVENT_SUMMARY_MAX}
          error={error('summary')}
        />
        <TextAreaField
          name="description"
          label={t('fields.description')}
          defaultValue={field('description')}
          maxLength={EVENT_DESCRIPTION_MAX}
          rows={6}
          error={error('description')}
        />
      </Section>

      <Section id="sec-quando" title={t('sections.when')} hint={t('sections.whenHint')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            name="timeZone"
            label={t('fields.timeZone')}
            options={EVENT_TIME_ZONES.map((z) => ({ value: z, label: t(`timeZones.${z}`) }))}
            defaultValue={field('timeZone')}
            error={error('timeZone')}
          />
          <SelectField
            name="format"
            label={t('fields.format')}
            options={EVENT_FORMATS.map((f) => ({ value: f, label: t(`format.${f}`) }))}
            defaultValue={field('format')}
            error={error('format')}
          />
          <TextField
            name="startsAt"
            type="datetime-local"
            label={t('fields.startsAt')}
            defaultValue={field('startsAt')}
            required
            error={error('startsAt')}
          />
          <TextField
            name="endsAt"
            type="datetime-local"
            label={t('fields.endsAt')}
            defaultValue={field('endsAt')}
            required
            error={error('endsAt')}
          />
        </div>
      </Section>

      <Section id="sec-onde" title={t('sections.where')} hint={t('sections.whereHint')}>
        <TextField
          name="venue"
          label={t('fields.venue')}
          hint={t('fields.venueHint')}
          defaultValue={field('venue')}
          maxLength={EVENT_VENUE_MAX}
          error={error('venue')}
        />
        <TextField
          name="address"
          label={t('fields.address')}
          defaultValue={field('address')}
          maxLength={EVENT_ADDRESS_MAX}
          error={error('address')}
        />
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
        <TextField
          name="streamUrl"
          type="url"
          label={t('fields.streamUrl')}
          hint={t('fields.streamUrlHint')}
          defaultValue={field('streamUrl')}
          maxLength={EVENT_STREAM_URL_MAX}
          error={error('streamUrl')}
        />
      </Section>

      <Section
        id="sec-inscricoes"
        title={t('sections.registration')}
        {...(owner === 'platform' && { hint: t('fields.platformNote') })}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {owner === 'organization' && (
            <>
              <SelectField
                name="audience"
                label={t('fields.audience')}
                options={EVENT_AUDIENCES.map((a) => ({ value: a, label: t(`audience.${a}`) }))}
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
            name="capacity"
            type="number"
            inputMode="numeric"
            min={1}
            max={EVENT_CAPACITY_MAX}
            label={t('fields.capacity')}
            hint={t('fields.capacityHint')}
            defaultValue={field('capacity')}
            error={error('capacity')}
          />
          <TextField
            name="registrationClosesAt"
            type="datetime-local"
            label={t('fields.registrationClosesAt')}
            hint={t('fields.registrationClosesAtHint')}
            defaultValue={field('registrationClosesAt')}
            error={error('registrationClosesAt')}
          />
        </div>
      </Section>

      <div>
        <SubmitButton
          label={event ? t('save') : t('create')}
          pending={event ? t('saving') : t('creating')}
        />
      </div>
    </form>
  );
}
