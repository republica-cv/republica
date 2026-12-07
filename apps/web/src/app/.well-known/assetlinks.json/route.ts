import { APP_ID } from '@republica/deep-links';
import { config } from '@/lib/config';

/** Lê as variáveis em cada pedido (mudam sem nova build). */
export const dynamic = 'force-dynamic';

/**
 * App Links (Android, entrega 2.11): confirma que a app assinada com estes certificados
 * pode abrir as ligações do site. Sem impressões digitais configuradas, não é publicado.
 */
export function GET() {
  if (config.androidCertFingerprints.length === 0) return new Response(null, { status: 404 });
  return Response.json(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: APP_ID,
          sha256_cert_fingerprints: config.androidCertFingerprints,
        },
      },
    ],
    { headers: { 'cache-control': 'public, max-age=3600' } },
  );
}
