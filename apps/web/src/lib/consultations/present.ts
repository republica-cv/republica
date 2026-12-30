import { sectionPath } from '@republica/deep-links';
import type { Consultation } from '@republica/validation';

/**
 * Lista (abertas ou fechadas; a da plataforma, na Ágora, ou a de uma organização, 3B.7c) ou
 * uma consulta (sempre na Ágora: a ligação que se partilha), com o resultado no URL.
 */
export function consultationsPath({
  id,
  closed = false,
  outcome,
  organization,
}: {
  id?: string;
  closed?: boolean;
  outcome?: Record<string, string>;
  /** A lista de uma organização (slug). */
  organization?: string | undefined;
}): string {
  const list = organization ? sectionPath('consultations', organization) : '/agora/consultas';
  const base = id ? `/agora/consultas/${id}` : list;
  const params = new URLSearchParams({ ...(closed && !id && { fase: 'fechadas' }), ...outcome });
  const query = params.toString();
  return `${base}${query ? `?${query}` : ''}${outcome ? '#consulta' : ''}`;
}

/** Território da consulta (para o texto do âmbito). */
export const territoryName = (c: Pick<Consultation, 'territory'>) => c.territory?.name ?? '';
