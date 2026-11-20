'use server';

import { ApiClientError } from '@republica/api-client';
import { idSchema } from '@republica/validation';
import { cookies } from 'next/headers';
import { hasAuthCookie } from '../auth/cookies';
import { authedApi } from '../auth/server';

/**
 * Apoios na web (entrega 2.3). A página da proposta está em cache (ISR): o botão pergunta
 * aqui, no servidor, com a sessão do pedido, se a pessoa apoia e qual a contagem atual.
 */

export interface EndorsementButtonState {
  signedIn: boolean;
  endorsed: boolean;
  /** null: usar a contagem da página (sem sessão ou quando o pedido falhou). */
  supportCount: number | null;
  /** O último pedido falhou (o botão mostra o aviso). */
  error?: boolean;
}

const signedOut: EndorsementButtonState = { signedIn: false, endorsed: false, supportCount: null };
const isUnauthorized = (e: unknown) => e instanceof ApiClientError && e.status === 401;

async function hasSession() {
  return hasAuthCookie((await cookies()).getAll().map((c) => c.name));
}

export async function endorsementStateAction(proposalId: unknown): Promise<EndorsementButtonState> {
  const id = idSchema.safeParse(proposalId);
  if (!id.success || !(await hasSession())) return signedOut;
  try {
    const state = await (await authedApi('pt-PT')).me.endorsements.get(id.data);
    return { signedIn: true, ...state };
  } catch (e) {
    return isUnauthorized(e)
      ? signedOut
      : { signedIn: true, endorsed: false, supportCount: null, error: true };
  }
}

export async function setEndorsementAction(
  proposalId: unknown,
  endorse: boolean,
): Promise<EndorsementButtonState> {
  const id = idSchema.safeParse(proposalId);
  if (!id.success || typeof endorse !== 'boolean' || !(await hasSession())) return signedOut;
  try {
    const api = (await authedApi('pt-PT')).me.endorsements;
    const state = endorse ? await api.endorse(id.data) : await api.withdraw(id.data);
    return { signedIn: true, ...state };
  } catch (e) {
    return isUnauthorized(e)
      ? signedOut
      : { signedIn: true, endorsed: !endorse, supportCount: null, error: true };
  }
}
