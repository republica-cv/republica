import 'server-only';
import { ApiClientError } from '@republica/api-client';
import { notFound } from 'next/navigation';
import { authedApi } from '../auth/server';

/** Carrega um item do painel; 404 da API (inexistente ou sem acesso) → página 404. */
export async function loadOr404<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'NOT_FOUND') notFound();
    throw error;
  }
}

/** Ilhas e concelhos (rota pública da API) para o campo "concelho". */
export async function loadTerritory() {
  try {
    return await (await authedApi()).territory();
  } catch {
    return { regions: [] };
  }
}
