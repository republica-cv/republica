'use client';

import { Button } from '@republica/ui';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormStatus } from 'react-dom';
import type { InputHTMLAttributes } from 'react';
import { PASSWORD_MAX, PASSWORD_MIN } from '@republica/validation';

/** Traduz uma chave de erro de `auth.errors.*` (com os limites da password). */
export function useAuthError() {
  const t = useTranslations('auth.errors');
  return (key: string | undefined) =>
    key && t.has(key) ? t(key, { min: PASSWORD_MIN, max: PASSWORD_MAX }) : undefined;
}

/** Campo com rótulo visível, dica e erro ligados ao input (aria-describedby). */
export function TextField({
  name,
  label,
  error,
  hint,
  ...input
}: {
  name: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = `campo-${name}`;
  const describedBy =
    [hint && `${id}-dica`, error && `${id}-erro`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-body-sm font-semibold text-fg">
        {label}
      </label>
      {hint && (
        <p id={`${id}-dica`} className="text-caption text-fg-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="min-h-11 rounded-md border border-line bg-canvas px-3 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        {...input}
      />
      {error && (
        <p id={`${id}-erro`} className="text-caption font-semibold text-negative">
          {error}
        </p>
      )}
    </div>
  );
}

/** Botão de envio com estado "a enviar" (desativa enquanto o servidor responde). */
export function SubmitButton({ label, pending }: { label: string; pending: string }) {
  const status = useFormStatus();
  return (
    <Button type="submit" loading={status.pending}>
      {status.pending ? pending : label}
    </Button>
  );
}

/** Mensagem de erro (anunciada) ou de sucesso (polida) no topo do formulário. */
export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: string }) {
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'flex items-start gap-2 rounded-md bg-negative/10 p-3 text-body-sm text-fg'
          : 'flex items-start gap-2 rounded-md bg-positive/10 p-3 text-body-sm text-fg'
      }
    >
      <Icon
        aria-hidden
        className={tone === 'error' ? 'mt-0.5 size-4 text-negative' : 'mt-0.5 size-4 text-positive'}
      />
      {children}
    </p>
  );
}
