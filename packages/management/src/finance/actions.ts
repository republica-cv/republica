import { ApiClientError, type ApiClient } from '@republica/api-client';
import {
  financeEntryCreateSchema,
  financeVoidSchema,
  idSchema,
  type FinanceEntryUpdate,
} from '@republica/validation';
import { redirect } from 'next/navigation';
import { apiErrorState, formValues, text, zodFieldErrors, type EditorState } from '../form';

/**
 * Gerir as contas (entregas 3.2c e 3B.9b), igual nos dois painéis: cada um passa a sua API
 * (`admin.finance` ou `console.finance(slug)`) e o caminho da tesouraria nele (`base`); as
 * Server Actions de cada app só chamam estas funções. Validação local com os mesmos esquemas
 * Zod da API (erros junto aos campos); a API volta a validar e garante os quatro olhos (quem
 * prepara não confirma). Nos partidos, a API devolve os avisos da lei: o formulário mostra-os
 * e só grava quando quem lança os aceita. Tudo fica na auditoria (API).
 */

export type FinanceApi = ApiClient['admin']['finance'];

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

/** Quem lança aceitou os avisos da lei (a caixa só aparece depois de a API os dar). */
const acknowledged = (form: FormData) => text(form, 'acknowledgeLaw') === '1';

/**
 * Erro da API: os avisos da lei (para aceitar), organização só de leitura, as regras da
 * entrada (ex.: `locked`) com texto próprio; o resto como no editor.
 */
function apiFailure(e: unknown): EditorState {
  if (e instanceof ApiClientError) {
    const law = e.details.filter((d) => d.path === 'law').map((d) => d.issue);
    if (law.length > 0) return { error: 'law', law };
    if (e.details.some((d) => d.path === 'organization')) return { error: 'readOnly' };
    const issue = e.details.find((d) => d.path === 'entry')?.issue;
    if (issue) return { error: issue };
  }
  return apiErrorState(e);
}

export async function createFinanceEntry(
  api: FinanceApi,
  base: string,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
  const result = parse(form);
  if (!result.ok) return failed(prev, form, { error: 'rules', fields: result.fields });
  let id: string;
  try {
    id = (await api.create({ ...result.data, ...(acknowledged(form) && { acknowledgeLaw: true }) }))
      .id;
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${base}/${id}?feito=created`);
}

/** Guardar uma entrada por confirmar: quem guarda passa a ter preparado. */
export async function updateFinanceEntry(
  api: FinanceApi,
  base: string,
  prev: EditorState,
  form: FormData,
): Promise<EditorState> {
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
    ...(acknowledged(form) && { acknowledgeLaw: true }),
  };
  try {
    await api.update(id.data, body);
  } catch (e) {
    return failed(prev, form, apiFailure(e));
  }
  redirect(`${base}/${id.data}?feito=saved`);
}

const CODES: Partial<Record<string, string>> = {
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
  NOT_FOUND: 'notFound',
};

/** Motivo da recusa: só leitura, o da entrada (ex.: `same_person`) ou o código geral. */
function errorKey(e: unknown) {
  if (!(e instanceof ApiClientError)) return 'unavailable';
  if (e.details.some((d) => d.path === 'organization')) return 'readOnly';
  return e.details[0]?.issue ?? CODES[e.code] ?? 'unavailable';
}

/** Confirmar, anular (com motivo) ou apagar: volta à página com o resultado no URL. */
export async function runFinanceCommand(api: FinanceApi, base: string, form: FormData) {
  const id = idSchema.safeParse(text(form, 'id'));
  const command = text(form, 'command');
  if (!id.success || !['confirm', 'void', 'delete'].includes(command)) {
    redirect(`${base}?erro=unavailable`);
  }
  const entryId = id.data ?? '';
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
  if (!error && command === 'delete') redirect(`${base}?feito=deleted`);
  const done = command === 'confirm' ? 'confirmed' : 'voided';
  redirect(`${base}/${entryId}?${error ? `erro=${error}` : `feito=${done}`}`);
}
