'use server';

import { ApiClientError } from '@republica/api-client';
import { savedItemParamsSchema } from '@republica/validation';
import { cookies } from 'next/headers';
import { hasAuthCookie } from '../auth/cookies';
import { authedApi } from '../auth/server';

/**
 * Itens guardados na web (docs/synchronization.md). As páginas de conteúdo são estáticas
 * (ISR): o botão pergunta o estado aqui, no servidor, com a sessão do pedido. A web está
 * sempre ligada, por isso fala diretamente com a API (sem fila offline).
 */

export interface SavedState {
  signedIn: boolean;
  saved: boolean;
  /** O pedido falhou (o botão mostra-se, mas sem estado confirmado). */
  error?: boolean;
}

const signedOut: SavedState = { signedIn: false, saved: false };

async function hasSession() {
  return hasAuthCookie((await cookies()).getAll().map((c) => c.name));
}

const isUnauthorized = (e: unknown) => e instanceof ApiClientError && e.status === 401;

export async function savedStateAction(input: unknown): Promise<SavedState> {
  const ref = savedItemParamsSchema.safeParse(input);
  if (!ref.success || !(await hasSession())) return signedOut;
  try {
    const { data } = await (await authedApi('pt-PT')).me.saved.list();
    return {
      signedIn: true,
      saved: data.some(
        (i) => i.targetType === ref.data.targetType && i.targetId === ref.data.targetId,
      ),
    };
  } catch (e) {
    return isUnauthorized(e) ? signedOut : { signedIn: true, saved: false, error: true };
  }
}

export async function setSavedAction(input: unknown, save: boolean): Promise<SavedState> {
  const ref = savedItemParamsSchema.safeParse(input);
  if (!ref.success || typeof save !== 'boolean' || !(await hasSession())) return signedOut;
  try {
    const api = (await authedApi('pt-PT')).me.saved;
    if (save) await api.save(ref.data.targetType, ref.data.targetId);
    else await api.remove(ref.data.targetType, ref.data.targetId);
    return { signedIn: true, saved: save };
  } catch (e) {
    return isUnauthorized(e) ? signedOut : { signedIn: true, saved: !save, error: true };
  }
}
