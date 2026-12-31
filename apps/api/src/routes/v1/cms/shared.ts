import type { Principal } from '@republica/auth';
import type { Prisma } from '@republica/database';
import type { FastifyRequest } from 'fastify';
import type { ListScope } from '../../../cms/policy.ts';

/**
 * Registo de auditoria (append-only) na MESMA transação da alteração:
 * ou ficam as duas, ou nenhuma.
 */
export async function audit(
  tx: Prisma.TransactionClient,
  request: FastifyRequest,
  p: Principal,
  action: string,
  entityType: 'proposal' | 'post' | 'document',
  entityId: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
) {
  await tx.auditLog.create({
    data: {
      actorId: p.userId,
      action,
      entityType,
      entityId,
      ...(before && { before: before as Prisma.InputJsonValue }),
      after: after as Prisma.InputJsonValue,
      requestId: request.id,
    },
  });
}

/**
 * Condição da listagem do CMS: os meus conteúdos + os que o papel permite ver.
 * `territory` traduz um âmbito (ilhas/concelhos) em condições da entidade;
 * entidades sem território passam `null` (papéis com âmbito só veem os seus).
 */
export function listWhere<W extends object>(
  p: Principal,
  scope: ListScope,
  territory: ((s: { regionIds: string[]; municipalityIds: string[] }) => W[]) | null,
): object {
  if (scope.kind === 'all') return {};
  if (scope.kind === 'scoped' && territory) {
    return { OR: [{ authorId: p.userId }, ...territory(scope)] };
  }
  return { authorId: p.userId };
}

/** Só os campos enviados num PATCH (sem chaves `undefined`). */
export function sentFields<T extends object>(
  input: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

/**
 * Quem vê uma notícia ou um documento (3B.8d): a visibilidade segue do público escolhido. Para
 * todos é público; para os filiados (com ou sem os simpatizantes) é interno. A BD confirma.
 */
export function withVisibility<
  T extends { audience?: 'everyone' | 'supporters' | 'members' | undefined },
>(fields: T): T & { visibility?: 'public' | 'internal' } {
  if (fields.audience === undefined) return fields;
  return { ...fields, visibility: fields.audience === 'everyone' ? 'public' : 'internal' };
}
