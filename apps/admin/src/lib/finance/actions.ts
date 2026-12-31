'use server';

import { ApiClientError } from '@republica/api-client';
import {
  financeEntryCreateSchema,
  financeVoidSchema,
  idSchema,
  type FinanceEntryUpdate,
} from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';
import {
  apiErrorState,
  formValues,
  text,
  zodFieldErrors,
  type EditorState,
} from '@republica/management/form';

/**
 * Tesouraria no painel (entrega 3.2c). Validação local com os mesmos esquemas Zod da API
 * (erros junto aos campos); a API volta a validar e garante os quatro olhos (quem
 * prepara não confirma). Tudo fica na auditoria (API).
 */

const failed = (prev: EditorState, form: FormData, state: EditorState): EditorState => ({
  ...state,
  values: formValues(form),
  attempt: (prev.attempt ?? 0) + 1,
});

/** "1 500,50" → "1500.50" (o que a API espera; \s inclui os espaços do Intl). */
const amountOf = (v: string) => v.replace(/\s/g, '').replace(',', '.');

function fromForm(form: FormData) {
  const kind = text(form, 'kind');
  return {
    kind,
    category: kind === 'donation' ? null : text(form, 'category') || null,
    date: text(form, 'date'),
    amount: amountOf(text(form, 'amount')),
    counterpartyKind: text(form, 'counterpartyKind') || null,
    counterpartyName: text(form, 'counterpartyName') || null,
    paymentMethod: text(form, 'paymentMethod') || null,
    description: text(form, 'description'),
    document: text(form, 'document') || null,
  };
}

function parse(form: FormData) {
  const data = fromForm(form);
  const parsed = financeEntryCreateSchema.safeParse(data);
  if (!parsed.success) return { ok: false, fields: zodFieldErrors(parsed.error, data) } as const;
  return { ok: true, data: parsed.data } as const;
}

function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError) {
    const issue = e.details.find((d) => d.path === 'entry')?.issue;
    if (issue) return { error: issue };
  }
  return apiErrorState(e);
}

export async function createFinanceAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'rules', fields: result.fields });
  let id: string;
  try {
    id = (await (await authedApi()).admin.finance.create(result.data)).id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/financas/${id}?feito=created`);
}

/** Guardar uma entrada por confirmar: quem guarda passa a ter preparado. */
export async function updateFinanceAction(prev: EditorState, form: FormData): Promise<EditorState> {
  const id = idSchema.safeParse(text(form, 'id'));
  if (!id.success) return { error: 'notFound' };
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'rules', fields: result.fields });
  const d = result.data;
  const body: FinanceEntryUpdate = {
    kind: d.kind,
    category: d.category,
    date: d.date,
    amount: d.amount,
    counterpartyKind: d.counterpartyKind,
    counterpartyName: d.counterpartyName,
    paymentMethod: d.paymentMethod,
    description: d.description,
    document: d.document,
  };
  try {
    await (await authedApi()).admin.finance.update(id.data, body);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`/financas/${id.data}?feito=saved`);
}

const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

const errorKey = (e: unknown) =>
  e instanceof ApiClientError
    ? (e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable')
    : 'unavailable';

/** Confirmar, anular (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function financeCommandAction(form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !['confirm', 'void', 'delete'].includes(command)) {
    redirect('/financas?erro=unavailable');
  }
  const entryId = id.data ?? '';
  const api = (await authedApi()).admin.finance;
  let error: string | null = null;
  try {
    if (command === 'confirm') await api.confirm(entryId);
    else if (command === 'delete') await api.remove(entryId);
    else {
      const reason = financeVoidSchema.safeParse({ reason: text(form, 'reason') });
      if (!reason.success) error = 'reasonRequired';
      else await api.void(entryId, reason.data);
    }
  } catch (e) {
    error = errorKey(e);
  }
  if (!error && command === 'delete') redirect('/financas?feito=deleted');
  const done = command === 'confirm' ? 'confirmed' : 'voided';
  redirect(`/financas/${entryId}?${error ? `erro=${error}` : `feito=${done}`}`);
}
