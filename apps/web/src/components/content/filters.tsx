import { Button, buttonVariants } from '@republica/ui';
import { getLocale } from 'next-intl/server';
import { getPathname, Link } from '@/i18n/navigation';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterField {
  name: string;
  label: string;
  /** Opções simples ou agrupadas (ex.: concelhos por ilha). */
  options: FilterOption[] | { group: string; options: FilterOption[] }[];
  value: string | undefined;
}

const isGrouped = (
  options: FilterField['options'],
): options is { group: string; options: FilterOption[] }[] =>
  options.length > 0 && 'group' in (options[0] as object);

/**
 * Filtros por GET: funcionam sem JavaScript, o URL é partilhável e o botão
 * "voltar" do navegador funciona. Cada campo tem "Todos" como primeira opção.
 */
export async function FilterForm({
  path,
  label,
  allLabel,
  applyLabel,
  clearLabel,
  fields,
}: {
  path: string;
  label: string;
  allLabel: string;
  applyLabel: string;
  clearLabel: string;
  fields: FilterField[];
}) {
  const locale = await getLocale();
  const active = fields.some((f) => f.value);
  return (
    <form
      method="get"
      action={getPathname({ href: path, locale })}
      aria-label={label}
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4 desktop:flex-row desktop:items-end"
    >
      <div className="grid flex-1 gap-4 sm:grid-cols-2 desktop:grid-cols-3">
        {fields.map((field) => (
          <label
            key={field.name}
            className="flex flex-col gap-1 text-body-sm font-semibold text-fg"
          >
            {field.label}
            <select
              name={field.name}
              defaultValue={field.value ?? ''}
              className="min-h-11 rounded-md border border-line bg-canvas px-3 text-body-sm font-normal text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <option value="">{allLabel}</option>
              {isGrouped(field.options)
                ? field.options.map((g) => (
                    <optgroup key={g.group} label={g.group}>
                      {g.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  ))
                : field.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
            </select>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{applyLabel}</Button>
        {active && (
          <Link href={path} className={buttonVariants({ variant: 'ghost' })}>
            {clearLabel}
          </Link>
        )}
      </div>
    </form>
  );
}

/** Mantém só valores conhecidos (um valor desconhecido no URL é ignorado, não dá erro). */
export function pick<T extends string>(value: string | undefined, allowed: readonly T[]) {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}
