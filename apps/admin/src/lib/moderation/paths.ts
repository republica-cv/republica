/** O que se modera: comentários (2.4), debates e grupos da Ágora (2.8). */
export const MODERATION_KINDS = ['comments', 'debates', 'groups'] as const;
export type ModerationKind = (typeof MODERATION_KINDS)[number];

/** Caminho da moderação com o tipo, a vista e, depois de uma decisão, o resultado. */
export function moderationPath({
  kind = 'comments',
  view = 'reported',
  outcome,
}: {
  kind?: ModerationKind;
  view?: 'reported' | 'hidden';
  outcome?: Record<string, string>;
}) {
  const params = new URLSearchParams({
    ...(kind !== 'comments' && { tipo: kind }),
    ...(view === 'hidden' && { vista: 'hidden' }),
    ...outcome,
  }).toString();
  return params ? `/moderacao?${params}` : '/moderacao';
}
