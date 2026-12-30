import { sectionPath, webPath } from '@republica/deep-links';

/**
 * Caminho de um evento na web (2.9b; na Ágora desde a 3B.8a, seja de quem for), com
 * parâmetros opcionais (ex.: o resultado da inscrição).
 */
export const eventPath = (slug: string, query?: Record<string, string>) => {
  const params = new URLSearchParams(query).toString();
  return `${webPath({ kind: 'event', slug })}${params ? `?${params}` : ''}`;
};

/** A agenda: a da plataforma (na Ágora) ou a de uma organização (na página dela). */
export const agendaPath = (organization?: string | null) =>
  organization ? sectionPath('agenda', organization) : '/agora/eventos';
