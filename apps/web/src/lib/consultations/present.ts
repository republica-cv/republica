import type { Consultation } from '@republica/validation';

/** Lista (abertas ou fechadas) ou uma consulta, com o resultado no URL. */
export function consultationsPath({
  id,
  closed = false,
  outcome,
}: {
  id?: string;
  closed?: boolean;
  outcome?: Record<string, string>;
}): string {
  const base = id ? `/agora/consultas/${id}` : '/agora/consultas';
  const params = new URLSearchParams({ ...(closed && !id && { fase: 'fechadas' }), ...outcome });
  const query = params.toString();
  return `${base}${query ? `?${query}` : ''}${outcome ? '#consulta' : ''}`;
}

/** Território da consulta (para o texto do âmbito). */
export const territoryName = (c: Pick<Consultation, 'territory'>) => c.territory?.name ?? '';
