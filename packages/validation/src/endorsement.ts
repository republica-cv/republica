import { z } from 'zod';

/**
 * Apoios (nível 1 de voto, docs/voting.md, entrega 2.3): um por pessoa e por proposta,
 * pode ser retirado. Só a contagem é pública; se apoiei ou não, só eu vejo.
 */
export const endorsementStateSchema = z.object({
  /** Se quem pede apoia o alvo. */
  endorsed: z.boolean(),
  supportCount: z.number().int().nonnegative(),
});
export type EndorsementState = z.infer<typeof endorsementStateSchema>;
