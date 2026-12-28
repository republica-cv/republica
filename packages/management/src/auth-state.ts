import type { TotpEnrollment } from '@republica/auth/gateway';

/** Estado dos formulários de entrada. Os erros são chaves de `auth.errors.*`. */
export interface FormState {
  error?: string | undefined;
  fields?: Record<string, string> | undefined;
}

export interface EnrollState extends FormState {
  enrollment?: TotpEnrollment | undefined;
}

export type AuthAction = (state: FormState, form: FormData) => Promise<FormState>;
export type StartEnrollAction = (state: EnrollState) => Promise<EnrollState>;
export type ConfirmEnrollAction = (state: EnrollState, form: FormData) => Promise<EnrollState>;
