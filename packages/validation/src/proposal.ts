import { z } from 'zod';

/**
 * Estados de uma proposta (especificação §12).
 * Rótulos visíveis vêm do i18n: `proposals.status.<valor>`.
 */
export const PROPOSAL_STATUSES = [
  'draft',
  'in_review',
  'public',
  'in_consultation',
  'approved',
  'implementation',
  'completed',
  'archived',
] as const;

export const proposalStatusSchema = z.enum(PROPOSAL_STATUSES);
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

/** Transições permitidas. Qualquer estado pode ser arquivado; arquivado só volta a rascunho. */
export const PROPOSAL_TRANSITIONS: Readonly<Record<ProposalStatus, readonly ProposalStatus[]>> = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'public', 'archived'],
  public: ['in_consultation', 'approved', 'archived'],
  in_consultation: ['public', 'approved', 'archived'],
  approved: ['implementation', 'archived'],
  implementation: ['completed', 'archived'],
  completed: ['archived'],
  archived: ['draft'],
};

export function canTransitionProposal(from: ProposalStatus, to: ProposalStatus): boolean {
  return PROPOSAL_TRANSITIONS[from].includes(to);
}
