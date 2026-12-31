'use server';

import { ApiClientError } from '@republica/api-client';
import { changedFields, formValues, text, zodFieldErrors } from '@republica/management/form';
import {
  ORGANIZATION_TERRITORY_ROLES,
  organizationProfileUpdateSchema,
  organizationRequestSchema,
  teamAddSchema,
} from '@republica/validation';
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

/** O símbolo (3B.5d): até 512 KB (a API volta a verificar o tamanho e o tipo, pelo conteúdo). */
const SYMBOL_MAX_BYTES = 512 * 1024;

/** Erros do símbolo com texto próprio, junto ao campo; o resto como nos outros formulários. */
function symbolFailure(e: unknown): ConsoleFormState {
  if (e instanceof ApiClientError) {
    const issue = e.details.find((d) => d.path === 'file')?.issue;
    if (issue === 'not_image') return { error: 'form', fields: { symbol: 'symbolNotImage' } };
    if (issue === 'too_large') return { error: 'form', fields: { symbol: 'symbolTooLarge' } };
  }
  return apiFailure(e);
}

/** Carregar (ou trocar) o símbolo: PNG, JPEG ou WebP. */
export async function uploadSymbolAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const slug = text(form, 'slug');
  const file = form.get('symbol');
  if (!(file instanceof File) || file.size === 0) {
    return failed(prev, form, { error: 'form', fields: { symbol: 'symbolRequired' } });
  }
  if (file.size > SYMBOL_MAX_BYTES) {
    return failed(prev, form, { error: 'form', fields: { symbol: 'symbolTooLarge' } });
  }
  try {
    await (await authedApi()).console.symbol.upload(slug, file, file.name);
  } catch (e) {
    return failed(prev, form, symbolFailure(e));
  }
  revalidatePath(`/${slug}`, 'layout');
  return { done: true, attempt: (prev.attempt ?? 0) + 1 };
}

/** Retirar o símbolo (a organização fica com as iniciais). */
export async function removeSymbolAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const slug = text(form, 'slug');
  try {
    await (await authedApi()).console.symbol.remove(slug);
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
  // O território vem num só campo: `region:<ilha>` ou `municipality:<concelho>` (3B.8c-4).
  const [kind, place] = text(form, 'territory').split(':');
  const raw = {
    email: text(form, 'email'),
    role: text(form, 'role'),
    ...(kind === 'region' && place && { region: place }),
    ...(kind === 'municipality' && place && { municipality: place }),
  };
  const parsed = teamAddSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = zodFieldErrors(parsed.error, raw);
    if (fields.email && fields.email !== 'required') fields.email = 'invalidEmail';
    if (fields.role) fields.role = 'required';
    // A coordenação sem o território certo, ou outro papel com território.
    if (fields.region || fields.municipality) {
      const needs = (ORGANIZATION_TERRITORY_ROLES as Partial<Record<string, string>>)[raw.role];
      fields.territory = needs ? 'territoryRequired' : 'territoryNotAllowed';
    }
    delete fields.region;
    delete fields.municipality;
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

// ───────────────────────── Registar uma organização (3B.4b) ─────────────────────────

/** Ligação para o navegador enviar o comprovativo diretamente para o armazenamento. */
export async function prepareProofUploadAction(
  sizeBytes: number,
): Promise<{ uploadId: string; url: string; contentType: string } | ConsoleFormState> {
  try {
    const ticket = await (await authedApi()).me.organizationRequests.proofUpload(sizeBytes);
    return { uploadId: ticket.uploadId, url: ticket.url, contentType: ticket.contentType };
  } catch (e) {
    if (e instanceof ApiClientError && e.details.some((d) => d.issue === 'too_large')) {
      return { error: 'form', fields: { proof: 'too_large' } };
    }
    return apiFailure(e);
  }
}

/** Erros do Zod → chaves de `console.errors`, junto ao campo certo. */
function requestFieldErrors(fields: Record<string, string>) {
  const out = { ...fields };
  if (out.contactEmail && out.contactEmail !== 'required') out.contactEmail = 'invalidEmail';
  if (out.website && out.website !== 'tooLong') out.website = 'invalidUrl';
  if (out.declaration) out.declaration = 'declaration';
  if (out.kind) out.kind = 'required';
  // O comprovativo chega como `proofUploadId`; o erro mostra-se no campo do ficheiro.
  if (out.proofUploadId) {
    out.proof = 'fileRequired';
    delete out.proofUploadId;
  }
  return out;
}

/**
 * Pedir o registo de uma organização. O comprovativo já foi enviado pelo navegador
 * (`proofUploadId`); a API verifica-o no armazenamento. Quem pede fica na direção e segue
 * para a página da organização (o painel pede o segundo fator, se ainda não o tiver).
 */
export async function registerOrganizationAction(
  prev: ConsoleFormState,
  form: FormData,
): Promise<ConsoleFormState> {
  const raw = {
    kind: text(form, 'kind'),
    name: text(form, 'name'),
    acronym: text(form, 'acronym'),
    description: text(form, 'description'),
    contactEmail: text(form, 'contactEmail'),
    website: text(form, 'website'),
    registrationRef: text(form, 'registrationRef'),
    proofUploadId: text(form, 'proofUploadId'),
    declaration: form.get('declaration') === 'on',
  };
  const parsed = organizationRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = requestFieldErrors(zodFieldErrors(parsed.error, raw));
    return { error: 'form', fields, attempt: (prev.attempt ?? 0) + 1 };
  }
  let slug: string;
  try {
    slug = (await (await authedApi()).me.organizationRequests.create(parsed.data)).slug;
  } catch (e) {
    const proof =
      e instanceof ApiClientError
        ? e.details.find((d) => d.path === 'body.proofUploadId')?.issue
        : undefined;
    const state: ConsoleFormState = proof
      ? { error: 'form', fields: { proof } }
      : e instanceof ApiClientError && e.details.some((d) => d.issue === 'too_many_open')
        ? { error: 'too_many_open' }
        : apiFailure(e);
    return { ...state, attempt: (prev.attempt ?? 0) + 1 };
  }
  redirect(`/${slug}`);
}

// ───────────────────────── Membros (3B.6a) ─────────────────────────

const MEMBER_ERRORS: Partial<Record<string, string>> = {
  NOT_FOUND: 'notFound',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
};

/**
 * Aprovar ou recusar um pedido de filiação. A API decide se a conta pode (member:manage na
 * organização, segundo fator, nunca o próprio pedido) e avisa a pessoa. O resultado volta
 * pelo URL (funciona sem JavaScript).
 */
export async function decideMemberAction(form: FormData) {
  const slug = text(form, 'slug');
  const userId = text(form, 'userId');
  const decision = text(form, 'decision') === 'approve' ? 'approve' : 'reject';
  const note = text(form, 'note') || undefined;
  const path = `/${encodeURIComponent(slug)}/membros`;
  let outcome: string;
  try {
    await (
      await authedApi()
    ).console.members.decide(slug, userId, {
      decision,
      ...(note && { note: note.slice(0, 500) }),
    });
    outcome = `resultado=${decision}`;
  } catch (e) {
    const readOnly =
      e instanceof ApiClientError && e.details.some((d) => d.path === 'organization');
    const key = readOnly
      ? 'readOnly'
      : e instanceof ApiClientError
        ? MEMBER_ERRORS[e.code]
        : undefined;
    outcome = `erro=${key ?? 'unavailable'}`;
  }
  revalidatePath(path);
  redirect(`${path}?${outcome}`);
}
