'use server';

import { ApiClientError } from '@republica/api-client';
import { memberParamsSchema, membershipDecisionSchema } from '@republica/validation';
import { redirect } from 'next/navigation';
import { authedApi } from '../auth/server';

const ERRORS: Partial<Record<string, string>> = {
  NOT_FOUND: 'notFound',
  CONFLICT: 'conflict',
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa',
  UNAUTHORIZED: 'mfa',
};

/**
 * Aprovar ou recusar um pedido de membro. A API decide se a conta pode (âmbito
 * territorial, MFA, não decidir o próprio pedido) e regista na auditoria. O resultado
 * volta pelo URL (funciona sem JavaScript; a lista atualiza-se).
 */
export async function decideMembershipAction(form: FormData) {
  const params = memberParamsSchema.safeParse({ userId: form.get('userId') });
  const body = membershipDecisionSchema.safeParse({
    decision: form.get('decision'),
    note: String(form.get('note') ?? '').trim() || undefined,
  });
  if (!params.success || !body.success) redirect('/membros?erro=unavailable');

  let outcome: string;
  try {
    await (await authedApi()).admin.memberships.decide(params.data.userId, body.data);
    outcome = `resultado=${body.data.decision === 'approve' ? 'aprovado' : 'recusado'}`;
  } catch (e) {
    const key = e instanceof ApiClientError ? ERRORS[e.code] : undefined;
    outcome = `erro=${key ?? 'unavailable'}`;
  }
  redirect(`/membros?${outcome}`);
}
