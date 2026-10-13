import type { MetadataRoute } from 'next';
import { config, isProduction } from '@/lib/config';

/** Só produção é indexável; staging e desenvolvimento ficam fora dos motores de pesquisa. */
export default function robots(): MetadataRoute.Robots {
  return isProduction
    ? { rules: { userAgent: '*', allow: '/' }, sitemap: `${config.siteUrl}/sitemap.xml` }
    : { rules: { userAgent: '*', disallow: '/' } };
}
