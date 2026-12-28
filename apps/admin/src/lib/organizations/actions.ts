'use server';

import { ApiClientError } from '@republica/api-client';
import { organizationDecisionSchema, organizationParamsSchema } from '@republica/validation';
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
 * Decidir sobre uma organização (3B.4b): verificar, recusar, suspender, reativar ou
 * arquivar. A API decide se a conta pode (organization:verify, segundo fator), se a
 * transição vale, e regista na auditoria. O resultado volta pelo URL (funciona sem
 * JavaScript).
 */
export async function decideOrganizationAction(form: FormData) {
  const params = organizationParamsSchema.safeParse({ slug: form.get('slug') });
  if (!params.success) redirect('/organizacoes?erro=notFound');
  const path = `/organizacoes/${encodeURIComponent(params.data.slug)}`;
  const body = organizationDecisionSchema.safeParse({
    action: form.get('action'),
    reason: String(form.get('reason') ?? '').trim() || undefined,
  });
  if (!body.success) {
    const missingReason = body.error.issues.some((i) => i.path[0] === 'reason');
    redirect(`${path}?erro=${missingReason ? 'reason' : 'unavailable'}`);
  }

  let outcome: string;
  try {
    await (await authedApi()).admin.organizations.decide(params.data.slug, body.data);
    outcome = `resultado=${body.data.action}`;
  } catch (e) {
    const key = e instanceof ApiClientError ? ERRORS[e.code] : undefined;
    outcome = `erro=${key ?? 'unavailable'}`;
  }
  redirect(`${path}?${outcome}`);
}
