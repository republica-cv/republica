import { APP_ID, APP_LINK_PREFIXES } from '@republica/deep-links';
import { config } from '@/lib/config';

/** Lê as variáveis em cada pedido (mudam sem nova build). */
export const dynamic = 'force-dynamic';

/**
 * Universal Links (iOS, entrega 2.11): os caminhos do site que abrem na app, com ou sem
 * idioma (`/agenda/…`, `/en/agenda/…`). Sem a equipa Apple configurada, não é publicado.
 */
export function GET() {
  if (!config.appleTeamId) return new Response(null, { status: 404 });
  const components = APP_LINK_PREFIXES.flatMap((prefix) => [
    { '/': `${prefix}/*` },
    { '/': `/*${prefix}/*` },
  ]);
  return Response.json(
    { applinks: { details: [{ appIDs: [`${config.appleTeamId}.${APP_ID}`], components }] } },
    { headers: { 'cache-control': 'public, max-age=3600' } },
  );
}
