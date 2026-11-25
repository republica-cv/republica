import { ApiClientError } from '@republica/api-client';
import { idSchema } from '@republica/validation';
import { authedApi } from '@/lib/auth/server';
import { reportLabels } from '@/lib/consultations/labels';
import { reportCsv } from '@/lib/consultations/report';

/**
 * Relatório de uma consulta em CSV (entrega 2.7b). A API decide quem o pode ver
 * (`consultation:manage`, com MFA) e regista cada pedido na auditoria; aqui só se converte.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/consultas/[id]/relatorio.csv'>,
) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return new Response(null, { status: 404 });
  try {
    const report = await (await authedApi()).admin.consultations.report(id);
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
