import { ApiClientError } from '@republica/api-client';
import { reportCsv, reportLabels } from '@republica/management/consultations/report';
import { idSchema, slugSchema } from '@republica/validation';
import { authedApi } from '@/lib/auth/server';

/**
 * Relatório de uma consulta da organização em CSV (3B.7b). A API decide quem o pode ver
 * (`consultation:manage` na organização, com o segundo fator) e regista cada pedido na
 * auditoria; aqui só se converte.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/[slug]/consultas/[id]/relatorio.csv'>,
) {
  const { slug, id } = await params;
  if (!slugSchema.safeParse(slug).success || !idSchema.safeParse(id).success) {
    return new Response(null, { status: 404 });
  }
  try {
    const report = await (await authedApi()).console.consultations(slug).report(id);
    return new Response(reportCsv(report, await reportLabels()), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="consulta-${id}.csv"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    const status =
      e instanceof ApiClientError && e.status >= 400 && e.status < 500 ? e.status : 502;
    return new Response(null, { status });
  }
}
