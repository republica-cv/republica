'use client';

import { useTranslations } from 'next-intl';
import { PASSWORD_MAX, PASSWORD_MIN } from '@republica/validation/constants';

/** Traduz uma chave de erro de `auth.errors.*` (com os limites da password). */
export function useAuthError() {
  const t = useTranslations('auth.errors');
  return (key: string | undefined) =>
    key && t.has(key) ? t(key, { min: PASSWORD_MIN, max: PASSWORD_MAX }) : undefined;
}

export { FormMessage, SubmitButton, TextField } from '@republica/ui';
