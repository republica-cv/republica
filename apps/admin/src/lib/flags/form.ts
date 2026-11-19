import { ApiClientError } from '@republica/api-client';
import type { FlagRules, UpdateFlag } from '@republica/validation';

/** O que está marcado no formulário (para o repor se a gravação falhar). */
export interface FlagFormValues {
  enabled: boolean;
  environments: string[];
  platforms: string[];
  roles: string[];
  percentage: string;
}

/** Estado do formulário de uma flag (resultado da última gravação). */
export interface FlagFormState {
  status: 'idle' | 'saved' | 'error';
  /** Chave da mensagem em admin.flags.errors. */
  error?: string;
  /** Valores enviados, quando falhou (o formulário não perde o que se marcou). */
  values?: FlagFormValues;
  /** Muda a cada envio (volta a montar o formulário e a anunciar a mensagem). */
  attempt?: number;
}

const list = (form: FormData, name: string) =>
  form
    .getAll(name)
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);

export function flagFormValues(form: FormData): FlagFormValues {
  return {
    enabled: form.get('enabled') === 'on',
    environments: list(form, 'environments'),
    platforms: list(form, 'platforms'),
    roles: list(form, 'roles'),
    percentage: String(form.get('percentage') ?? '').trim(),
  };
}

/**
 * Formulário → pedido à API. Grupos sem nada marcado e percentagem vazia são "sem
 * regra" (vale para todos). Quem valida é o esquema Zod (aqui e de novo na API).
 */
export function flagFromForm(form: FormData): UpdateFlag {
  const values = flagFormValues(form);
  const rules: Record<string, unknown> = {};
  for (const name of ['environments', 'platforms', 'roles'] as const) {
    if (values[name].length > 0) rules[name] = values[name];
  }
  if (values.percentage !== '') rules.percentage = Number(values.percentage.replace(',', '.'));
  return { enabled: values.enabled, rules: rules as FlagRules };
}

export function flagErrorState(
  error: unknown,
  attempt: number,
  values: FlagFormValues,
): FlagFormState {
  const code = error instanceof ApiClientError ? error.code : null;
  const key: Partial<Record<string, string>> = {
    VALIDATION_ERROR: 'invalid',
    BAD_REQUEST: 'invalid',
    FORBIDDEN: 'forbidden',
    MFA_REQUIRED: 'mfa',
    UNAUTHORIZED: 'mfa',
    NOT_FOUND: 'notFound',
  };
  return { status: 'error', error: (code && key[code]) ?? 'unavailable', attempt, values };
}
