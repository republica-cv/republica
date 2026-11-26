'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema, slugSchema, volunteerProfileInputSchema } from '@republica/validation';
import { hasLocale } from 'next-intl';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { signInPath } from '../auth/paths';
import { authedApi } from '../auth/server';
import { opportunityPath, VOLUNTEER_PAGE } from './paths';

/**
 * Voluntariado na web (entrega 2.10b). A API decide tudo (sessão, regras, consentimento);
 * aqui só se lê o formulário com o mesmo esquema e se traduzem os erros em chaves de
 * `volunteering.errors.*`.
 */

export interface ProfileFormValues {
  areas: string[];
  availability: string[];
  skills: string;
  remote: boolean;
  where: 'cv' | 'diaspora';
  municipality: string;
  diasporaCountry: string;
  note: string;
  suggestions: boolean;
}

export interface ProfileFormState {
  /** Chave em `volunteering.errors.*`. */
  error?: string;
  fields?: Partial<Record<'areas' | 'availability' | 'skills' | 'place' | 'note', string>>;
  values?: ProfileFormValues;
  attempt?: number;
}

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
};
const all = (form: FormData, key: string) =>
  form.getAll(key).filter((v): v is string => typeof v === 'string');
function localeOf(form: FormData) {
  const value = text(form, 'locale');
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/** "fotografia, inglês ,," → ["fotografia", "inglês"]. */
const skillsFrom = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

export async function saveVolunteerAction(
  prev: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const locale = localeOf(form);
  const where = text(form, 'where') === 'diaspora' ? 'diaspora' : 'cv';
  const values: ProfileFormValues = {
    areas: all(form, 'areas'),
    availability: all(form, 'availability'),
    skills: text(form, 'skills'),
    remote: form.get('remote') === 'on',
    where,
    municipality: text(form, 'municipality'),
    diasporaCountry: text(form, 'diasporaCountry'),
    note: text(form, 'note'),
    suggestions: form.get('suggestions') === 'on',
  };
  const attempt = (prev.attempt ?? 0) + 1;
  const place = where === 'cv' ? values.municipality : values.diasporaCountry;
  const parsed = volunteerProfileInputSchema.safeParse({
    areas: values.areas,
    availability: values.availability,
    skills: skillsFrom(values.skills),
    remote: values.remote,
    ...(where === 'cv' && place && { municipality: place }),
    ...(where === 'diaspora' && place && { diasporaCountry: place }),
    ...(values.note && { note: values.note }),
    suggestions: values.suggestions,
  });
  const fields: ProfileFormState['fields'] = place ? {} : { place: 'place' };
  for (const issue of parsed.error?.issues ?? []) {
    const field = String(issue.path[0]);
    if (field === 'areas') fields.areas = 'areas';
    else if (field === 'availability') fields.availability = 'availability';
    else if (field === 'skills') fields.skills = 'skills';
    else if (field === 'note') fields.note = 'note';
    else fields.place = 'place';
  }
  if (!parsed.success || Object.keys(fields).length > 0) {
    return { error: 'form', fields, values, attempt };
  }
  try {
    await (await authedApi(locale)).me.volunteer.save(parsed.data);
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect({ href: signInPath(VOLUNTEER_PAGE), locale });
    }
    if (e instanceof ApiClientError && e.code === 'VALIDATION_ERROR') {
      return { error: 'form', fields: { place: 'place' }, values, attempt };
    }
    return { error: 'unavailable', values, attempt };
  }
  return redirect({ href: `${VOLUNTEER_PAGE}?perfil=guardado`, locale });
}

export async function deleteVolunteerAction(form: FormData) {
  const locale = localeOf(form);
  await (await authedApi(locale)).me.volunteer.remove().catch(() => null);
  redirect({ href: `${VOLUNTEER_PAGE}?perfil=apagado`, locale });
}

/** Candidatar-me (com consentimento) ou retirar a candidatura; volta com o resultado. */
export async function applicationAction(form: FormData) {
  const locale = localeOf(form);
  const id = idSchema.safeParse(text(form, 'opportunityId'));
  const slug = slugSchema.safeParse(text(form, 'slug'));
  if (!id.success || !slug.success) return redirect({ href: VOLUNTEER_PAGE, locale });
  const withdraw = text(form, 'op') === 'withdraw';
  const back = (query: Record<string, string>) =>
    redirect({ href: `${opportunityPath(slug.data, query)}#candidatura`, locale });
  if (!withdraw && form.get('consent') !== 'on') return back({ erro: 'consent' });
  let outcome: Record<string, string>;
  try {
    const api = (await authedApi(locale)).me.volunteer;
    if (withdraw) {
      await api.withdraw(id.data);
      outcome = { candidatura: 'retirada' };
    } else {
      const message = text(form, 'message');
      await api.apply({ opportunityId: id.data, consent: true, ...(message && { message }) });
      outcome = { candidatura: 'ok' };
    }
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      redirect({ href: signInPath(opportunityPath(slug.data)), locale });
    }
    const issue = e instanceof ApiClientError ? e.details[0]?.issue : undefined;
    outcome = { erro: issue === 'closed' || issue === 'already_applied' ? issue : 'unavailable' };
  }
  return back(outcome);
}
