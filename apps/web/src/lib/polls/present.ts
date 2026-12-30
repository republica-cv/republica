import { sectionPath } from '@republica/deep-links';
import type { Poll } from '@republica/validation';

/** Motivos de recusa de uma resposta (detalhes da API) que a página sabe explicar. */
export const POLL_ERRORS = [
  'already_answered',
  'closed',
  'members_only',
  'too_many',
  'invalid',
  'unavailable',
] as const;
export type PollError = (typeof POLL_ERRORS)[number];

export const isPollError = (value: string | undefined): value is PollError =>
  (POLL_ERRORS as readonly string[]).includes(value ?? '');

/**
 * Caminho da lista (abertas ou fechadas; a da plataforma, na Ágora, ou a de uma organização,
 * 3B.7c) ou de uma sondagem (sempre na Ágora: a ligação que se partilha), com o resultado de
 * uma resposta no URL e a âncora do cartão (o foco volta à sondagem respondida).
 */
export function pollsPath({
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
  const list = organization ? sectionPath('polls', organization) : '/agora/sondagens';
  const base = id ? `/agora/sondagens/${id}` : list;
  const params = new URLSearchParams({ ...(closed && !id && { fase: 'fechadas' }), ...outcome });
  const query = params.toString();
  const anchor = outcome?.sondagem ? `#sondagem-${outcome.sondagem}` : '';
  return `${base}${query ? `?${query}` : ''}${anchor}`;
}

export interface ResultRow {
  id: string;
  label: string;
  count: number;
  /** Sobre quem participou (escolha múltipla pode somar mais de 100%). */
  ratio: number;
}

/** Linhas de resultados, pela ordem das opções; null se ainda não são visíveis. */
export function resultRows(poll: Poll): ResultRow[] | null {
  if (!poll.results) return null;
  const counts = new Map(poll.results.options.map((o) => [o.optionId, o.count]));
  return poll.options.map((o) => {
    const count = counts.get(o.id) ?? 0;
    return {
      id: o.id,
      label: o.label,
      count,
      ratio: poll.participants > 0 ? count / poll.participants : 0,
    };
  });
}

/** Resultado da última resposta (no URL), só para a sondagem respondida. */
export function outcomeFrom(
  query: Record<string, string | string[] | undefined>,
  pollId: string,
): { answered: boolean; error: PollError | null } | undefined {
  const first = (key: string) => {
    const value = query[key];
    return (Array.isArray(value) ? value[0] : value) || undefined;
  };
  if (first('sondagem') !== pollId) return undefined;
  const error = first('erro');
  return { answered: first('resposta') === 'ok', error: isPollError(error) ? error : null };
}
