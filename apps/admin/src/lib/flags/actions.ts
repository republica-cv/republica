'use server';

import { flagKeySchema, updateFlagSchema } from '@republica/validation';
import { revalidatePath } from 'next/cache';
import { authedApi } from '../auth/server';
import { flagErrorState, flagFormValues, flagFromForm, type FlagFormState } from './form';

/**
 * Guardar uma flag. Valida com o mesmo esquema da API (que volta a validar, decide a
 * permissão feature_flag:manage e regista na auditoria).
 */
export async function updateFlagAction(
  prev: FlagFormState,
  form: FormData,
): Promise<FlagFormState> {
  const attempt = (prev.attempt ?? 0) + 1;
  const values = flagFormValues(form);
  const key = flagKeySchema.safeParse(form.get('key'));
  const body = updateFlagSchema.safeParse(flagFromForm(form));
  if (!key.success || !body.success) return { status: 'error', error: 'invalid', attempt, values };
  try {
    await (await authedApi()).admin.flags.update(key.data, body.data);
  } catch (error) {
    return flagErrorState(error, attempt, values);
  }
  revalidatePath('/funcionalidades');
  return { status: 'saved', attempt };
}
