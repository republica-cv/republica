import 'server-only';
import { ApiClientError } from '@republica/api-client';
import { slugSchema, type OrganizationDetail } from '@republica/validation';
import { cache } from 'react';
import { serverApi } from '@/lib/api';

/** Uma organização verificada, com as secções que tem; null se não existir (ou não estiver verificada). */
export const loadOrganization = cache(
  async (locale: string, slug: string): Promise<OrganizationDetail | null | 'error'> => {
    if (!slugSchema.safeParse(slug).success) return null;
    try {
      return await serverApi(locale).organizations.get(slug);
    } catch (e) {
      return e instanceof ApiClientError && e.status === 404 ? null : 'error';
    }
  },
);
