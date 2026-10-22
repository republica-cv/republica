import { NextResponse, type NextRequest } from 'next/server';
import { authedApi } from '@/lib/auth/server';

/**
 * Descarregar o PDF de uma versão (qualquer estado) a partir do painel: pede à API
 * uma ligação temporária com o token da sessão e redireciona. A API decide o acesso.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<'/documentos/[id]/versoes/[versao]/ficheiro'>,
) {
  const { id, versao } = await params;
  const version = Number(versao);
  const back = new URL(`/documentos/${encodeURIComponent(id)}`, request.nextUrl.origin);
  if (!Number.isInteger(version) || version < 1) return NextResponse.redirect(back, 303);
  try {
    const link = await (await authedApi()).cms.documents.fileLink(id, version);
    const response = NextResponse.redirect(link.url, 303);
    response.headers.set('cache-control', 'no-store');
    return response;
  } catch {
    back.searchParams.set('erro', 'notFound');
    return NextResponse.redirect(back, 303);
  }
}
