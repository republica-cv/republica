import type { Permission } from '@republica/auth';
import type { Database } from '@republica/database';
import { FIRST_ORGANIZATION_ID, slugSchema } from '@republica/validation';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { managedOwner } from '../lib/participation.ts';
import { requirePrincipal } from '../plugins/access-policy.ts';
import type { EditorialPolicy } from './policy.ts';

/**
 * De quem é o conteúdo que uma rota do CMS gere (ADR-019, 3B.8c): as propostas, as notícias e
 * os documentos são sempre de uma organização. O painel de cada organização gere os dela
 * (`/console/organizations/:slug/cms/...`, a direção, os editores e, nas propostas, os
 * filiados); o CMS do painel da plataforma (`/cms/...`) ainda gere os do Movimento
 * Libertário, até passarem para o painel dele (3B.8c-3).
 */
export interface ContentContext {
  organizationId: string;
  /** Estado da organização: só as verificadas mudam. */
  status: string;
  /** As regras editoriais com os papéis certos (os da organização, no painel dela). */
  policy: EditorialPolicy;
}

/** Os parâmetros das rotas, nos dois sítios (no painel da organização, também o slug). */
export const withSlug = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.extend({ slug: slugSchema.optional() });

/**
 * As mesmas rotas em dois sítios. Cada uma dá o contexto do pedido: a organização e as
 * regras editoriais (no painel da organização, só contam os papéis dela).
 */
export function contentSurfaces(
  db: Database,
  policy: EditorialPolicy & { forOrganization(id: string): EditorialPolicy },
  permission: Permission,
  resource: 'proposals' | 'posts' | 'documents',
) {
  return [
    {
      base: `/cms/${resource}`,
      access: { permission } as const,
      context: async (): Promise<ContentContext> => ({
        organizationId: FIRST_ORGANIZATION_ID,
        status: 'verified',
        policy,
      }),
    },
    {
      base: `/console/organizations/:slug/cms/${resource}`,
      access: 'authenticated' as const,
      context: async (request: FastifyRequest): Promise<ContentContext> => {
        const owner = await managedOwner(
          db,
          requirePrincipal(request),
          (request.params as { slug?: string }).slug ?? '',
          permission,
        );
        const organizationId = owner.organizationId ?? '';
        return {
          organizationId,
          status: owner.status,
          policy: policy.forOrganization(organizationId),
        };
      },
    },
  ];
}
