import 'server-only';
import { ApiClientError } from '@republica/api-client';
import type { ConsoleOrganization } from '@republica/validation';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { signInPath, verifyPath } from '../auth/paths';
import { authedApi } from '../auth/server';

/**
 * Uma organização onde a pessoa tem papel (a API decide). Sem papel ou inexistente: 404
 * (não se revela que existe); papel à espera do segundo fator: verificar o código.
 * Outro erro (API em baixo): null, e a página mostra o estado de erro.
 */
export const loadOrganization = cache(async (slug: string): Promise<ConsoleOrganization | null> => {
  try {
    return await (await authedApi()).console.organization(slug);
  } catch (e) {
    if (e instanceof ApiClientError) {
      if (e.code === 'NOT_FOUND' || e.code === 'VALIDATION_ERROR') notFound();
      if (e.code === 'MFA_REQUIRED') redirect(verifyPath(`/${slug}`));
      if (e.code === 'UNAUTHORIZED') redirect(signInPath(`/${slug}`));
    }
    return null;
  }
});

/** As organizações onde a pessoa tem papel, ou null se a API não respondeu. */
export const loadOrganizations = cache(async (): Promise<ConsoleOrganization[] | null> => {
  try {
    return (await (await authedApi()).console.organizations()).data;
  } catch {
    return null;
  }
});

/** Perfil e equipa: só a direção (`organization:manage`). A API volta a verificar. */
export const canManage = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('organization:manage');

/** Filiados e simpatizantes: a direção (`member:manage`). A API volta a verificar. */
export const canManageMembers = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('member:manage');

/** Sondagens e consultas (3B.7): a direção e os editores. A API volta a verificar. */
export const canManagePolls = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('poll:manage');
export const canManageConsultations = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('consultation:manage');

/** Eventos (3B.8b): a direção e os editores. A API volta a verificar. */
export const canManageEvents = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('event:manage');

/** As contas (3B.9b): a tesouraria e a direção. A API volta a verificar. */
export const canManageFinance = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('finance:manage');

/** Só as organizações verificadas aceitam mudanças (suspensas e arquivadas: só leitura). */
export const isWritable = (org: Pick<ConsoleOrganization, 'status'>) => org.status === 'verified';

/**
 * Conteúdo (3B.8c-2): propostas para a direção, os editores e os filiados (estes só as suas,
 * para enviar para revisão); notícias e documentos para a direção e os editores. A API volta a
 * verificar.
 */
export const canWriteProposals = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('proposal:create');
export const canManagePosts = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('post:create');
export const canManageDocuments = (org: Pick<ConsoleOrganization, 'permissions'>) =>
  org.permissions.includes('document:create');
