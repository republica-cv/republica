'use client';

import { CircleAlert, CircleCheck } from 'lucide-react';
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useFormStatus } from 'react-dom';
import { cn } from '../lib/cn';
import { Button, type ButtonProps } from './button';

/**
 * Peças de formulário acessíveis, partilhadas por web e admin. Textos chegam já
 * traduzidos (nenhuma string fixa aqui). Rótulo sempre visível; dica e erro ligados
 * ao campo por aria-describedby; erro marcado com aria-invalid.
 */

interface FieldProps {
  name: string;
  /** id próprio quando a mesma página tem dois campos com o mesmo nome. */
  id?: string | undefined;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
}

const controlClass =
  'rounded-md border border-line bg-canvas px-3 text-body text-fg aria-invalid:border-negative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

/** ids estáveis a partir do nome (nomes como "sources.0.url" são válidos). */
const fieldId = (name: string) => `campo-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

function useField({ name, id: ownId, error, hint }: FieldProps) {
  const id = ownId ?? fieldId(name);
  const describedBy =
    [hint && `${id}-dica`, error && `${id}-erro`].filter(Boolean).join(' ') || undefined;
  return {
    id,
    control: {
      id,
      name,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': describedBy,
    },
  };
}

function FieldShell({
  id,
  label,
  hint,
  error,
  children,
}: Omit<FieldProps, 'name'> & { id: string; children: ReactNode }) {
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
      {children}
      {error && (
        <p id={`${id}-erro`} className="text-caption font-semibold text-negative">
          {error}
        </p>
      )}
    </div>
  );
}

/** Campo de texto de uma linha. */
export function TextField({
  name,
  id: ownId,
  label,
  error,
  hint,
  className,
  ...input
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const { id, control } = useField({ name, id: ownId, label, error, hint });
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input {...control} className={cn('min-h-11', controlClass, className)} {...input} />
    </FieldShell>
  );
}

/** Texto longo (várias linhas). */
export function TextAreaField({
  name,
  id: ownId,
  label,
  error,
  hint,
  className,
  rows = 5,
  ...textarea
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { id, control } = useField({ name, id: ownId, label, error, hint });
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <textarea
        {...control}
        rows={rows}
        className={cn('py-2 leading-relaxed', controlClass, className)}
        {...textarea}
      />
    </FieldShell>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

/** Lista de escolha; opções simples ou agrupadas (ex.: concelhos por ilha). */
export function SelectField({
  name,
  id: ownId,
  label,
  error,
  hint,
  options,
  placeholder,
  className,
  ...select
}: FieldProps & {
  options: SelectOption[] | { group: string; options: SelectOption[] }[];
  /** Primeira opção vazia (ex.: "Nacional", "Escolha…"). */
  placeholder?: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const { id, control } = useField({ name, id: ownId, label, error, hint });
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select {...control} className={cn('min-h-11', controlClass, className)} {...select}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) =>
          'group' in o ? (
            <optgroup key={o.group} label={o.group}>
              {o.options.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </FieldShell>
  );
}

/** Botão de envio com estado "a enviar" (desativa enquanto o servidor responde). */
export function SubmitButton({
  label,
  pending,
  busy = false,
  ...button
}: {
  label: string;
  pending: string;
  /** Ocupado por trabalho fora da ação do formulário (ex.: envio direto de um ficheiro). */
  busy?: boolean;
} & Omit<ButtonProps, 'type' | 'loading' | 'children'>) {
  const status = useFormStatus();
  const loading = status.pending || busy;
  return (
    <Button type="submit" loading={loading} {...button}>
      {loading ? pending : label}
    </Button>
  );
}

/** Mensagem de erro (anunciada) ou de sucesso (polida) no topo do formulário. */
export function FormMessage({
  tone,
  children,
}: {
  tone: 'error' | 'success';
  children: ReactNode;
}) {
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
