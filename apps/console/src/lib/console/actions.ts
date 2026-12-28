'use server';

import { ApiClientError } from '@republica/api-client';
import { changedFields, formValues, text, zodFieldErrors } from '@republica/management/form';
import { organizationProfileUpdateSchema, teamAddSchema } from '@republica/validation';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import type { ConsoleFormState } from './state';

/**
 * Server Actions do painel das organizações (3B.3b): perfil e equipa. Validação local com
 * os mesmos esquemas Zod da API; a API volta a validar e decide tudo pelo papel na
 * organização (ADR-019). Tudo fica na auditoria (API).
 */

const failed = (
  prev: ConsoleFormState,
  form: FormData,
  state: ConsoleFormState,
): ConsoleFormState => ({ ...state, values: formValues(form), attempt: (prev.attempt ?? 0) + 1 });

/** Erro da API → chave de `console.errors` (geral ou por campo). */
function apiFailure(e: unknown): ConsoleFormState {
  if (!(e instanceof ApiClientError)) return { error: 'unavailable' };
  for (const d of e.details) {
    if (d.issue === 'no_account') return { error: 'form', fields: { email: 'no_account' } };
    if (d.issue === 'exists' || d.issue === 'last_admin') return { error: d.issue };
    if (d.path === 'organization') return { error: 'readOnly' };
  }
  switch (e.code) {
    case 'VALIDATION_ERROR': {
      const fields: Record<string, string> = {};
      for (const d of e.details) fields[d.path.replace(/^body\./, '')] = 'invalid';
      return { error: 'form', fields };
    }
    case 'MFA_REQUIRED':
    case 'UNAUTHORIZED':
      return { error: 'mfa' };
    case 'NOT_FOUND':
      return { error: 'notFound' };
    case 'RATE_LIMITED':
      return { error: 'rateLimited' };
    default:
      return { error: 'unavailable' };
  }
}

/** Mensagens próprias da cor, do email e do site. */
function profileFieldErrors(fields: Record<string, string>) {
  const own: Record<string, string> = {
    accentColor: 'invalidColor',
    contactEmail: 'invalidEmail',
    website: 'invalidUrl',
  };
  for (const [field, key] of Object.entries(own)) {
    if (fields[field] && fields[field] !== 'tooLong') fields[field] = key;
  }
  return fields;
}

export async function updateProfileAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const slug = text(form, 'slug');
  const raw = {
    acronym: text(form, 'acronym'),
    description: text(form, 'description'),
    accentColor: text(form, 'accentColor'),
    contactEmail: text(form, 'contactEmail'),
    website: text(form, 'website'),
  };
  const parsed = organizationProfileUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = profileFieldErrors(zodFieldErrors(parsed.error, raw));
    return failed(prev, form, { error: 'form', fields });
  }
  const api = await authedApi();
  try {
    // Só o que mudou (a auditoria fica com o antes e o depois de cada campo).
    const current = await api.console.organization(slug);
    const changes = changedFields(parsed.data, current);
    if (Object.keys(changes).length === 0) return failed(prev, form, { error: 'noChanges' });
    await api.console.updateProfile(slug, changes);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  revalidatePath(`/${slug}`, 'layout');
  return { done: true, attempt: (prev.attempt ?? 0) + 1 };
}

export async function addTeamMemberAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const slug = text(form, 'slug');
  const raw = { email: text(form, 'email'), role: text(form, 'role') };
  const parsed = teamAddSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = zodFieldErrors(parsed.error, raw);
    if (fields.email && fields.email !== 'required') fields.email = 'invalidEmail';
    if (fields.role) fields.role = 'required';
    return failed(prev, form, { error: 'form', fields });
  }
  try {
    await (await authedApi()).console.team.add(slug, parsed.data);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  revalidatePath(`/${slug}/equipa`);
  return { done: true, attempt: (prev.attempt ?? 0) + 1 };
}

export async function removeTeamMemberAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const slug = text(form, 'slug');
  try {
    await (await authedApi()).console.team.remove(slug, text(form, 'grantId'));
  } catch (e) {
    return { ...apiFailure(e), attempt: (prev.attempt ?? 0) + 1 };
  }
  // Quem retira o próprio papel pode deixar de ter acesso: volta à lista das organizações.
  if (text(form, 'self') === '1') redirect('/');
  revalidatePath(`/${slug}/equipa`);
  return { attempt: (prev.attempt ?? 0) + 1 };
}
