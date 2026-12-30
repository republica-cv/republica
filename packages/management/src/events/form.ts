import { isoToZonedInput, zonedInputToIso } from '@republica/localization/format';
import { EVENT_DEFAULT_TIME_ZONE, type AdminEvent } from '@republica/validation';
import { text } from '../form';

/**
 * Formulário dos eventos (entrega 2.9b): FormData → dados da API. As horas escrevem-se na
 * hora local do evento (o fuso escolhido no formulário) e vão para a API em UTC.
 */

/** Fusos para escolher: Cabo Verde e os países com mais diáspora cabo-verdiana. */
export const EVENT_TIME_ZONES = [
  'Atlantic/Cape_Verde',
  'Europe/Lisbon',
  'America/New_York',
  'Europe/Paris',
  'Europe/Amsterdam',
  'Europe/Luxembourg',
  'Europe/Rome',
  'Europe/Madrid',
  'Europe/London',
  'America/Sao_Paulo',
  'Africa/Dakar',
  'Africa/Luanda',
] as const;

export function eventFromForm(form: FormData) {
  const timeZone = text(form, 'timeZone') || EVENT_DEFAULT_TIME_ZONE;
  const capacity = text(form, 'capacity');
  return {
    title: text(form, 'title'),
    summary: text(form, 'summary'),
    description: text(form, 'description'),
    format: text(form, 'format'),
    timeZone,
    startsAt: zonedInputToIso(text(form, 'startsAt'), timeZone) ?? '',
    endsAt: zonedInputToIso(text(form, 'endsAt'), timeZone) ?? '',
    venue: text(form, 'venue'),
    address: text(form, 'address'),
    municipality: text(form, 'municipality') || null,
    streamUrl: text(form, 'streamUrl') || null,
    capacity: capacity === '' ? null : Number(capacity),
    // Os da plataforma não mostram estes campos: para qualquer conta e públicos.
    audience: text(form, 'audience') || 'everyone',
    visibility: text(form, 'visibility') || 'public',
    registrationClosesAt: zonedInputToIso(text(form, 'registrationClosesAt'), timeZone),
  };
}

/** Valores do formulário a partir do evento guardado (horas no fuso do evento). */
export function eventToFields(event: AdminEvent | null): Record<string, string> {
  const timeZone = event?.timeZone ?? EVENT_DEFAULT_TIME_ZONE;
  return {
    title: event?.title ?? '',
    summary: event?.summary ?? '',
    description: event?.description ?? '',
    format: event?.format ?? 'in_person',
    timeZone,
    startsAt: isoToZonedInput(event?.startsAt ?? null, timeZone),
    endsAt: isoToZonedInput(event?.endsAt ?? null, timeZone),
    venue: event?.venue ?? '',
    address: event?.address ?? '',
    municipality: event?.municipality?.slug ?? '',
    streamUrl: event?.streamUrl ?? '',
    capacity: event?.capacity === null || event === null ? '' : String(event.capacity),
    audience: event?.audience ?? 'everyone',
    visibility: event?.visibility ?? 'public',
    registrationClosesAt: isoToZonedInput(event?.registrationClosesAt ?? null, timeZone),
  };
}

/** Erros próprios dos eventos (as regras do evento inteiro) com texto próprio. */
const SPECIFIC: Record<string, Record<string, string>> = {
  endsAt: { invalid: 'endsAfterStart', before_start: 'endsAfterStart', too_long: 'eventTooLong' },
  venue: { invalid: 'venueRequired', required: 'venueRequired' },
  registrationClosesAt: { invalid: 'registrationAfterEnd', after_end: 'registrationAfterEnd' },
  capacity: { below_registered: 'belowRegistered' },
  timeZone: { invalid: 'timeZone' },
};

export function eventFieldErrors(fields: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) out[key] = SPECIFIC[key]?.[value] ?? value;
  return out;
}
