import { NextResponse, type NextRequest } from 'next/server';
import { authedApi } from '@/lib/auth/server';

/**
 * Abrir o comprovativo do registo de uma organização: pede à API uma ligação temporária
 * com o token da sessão e redireciona. A API decide o acesso e regista cada abertura.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<'/organizacoes/[slug]/comprovativo'>,
) {
  const { slug } = await params;
  const back = new URL(`/organizacoes/${encodeURIComponent(slug)}`, request.nextUrl.origin);
  try {
    const link = await (await authedApi()).admin.organizations.proof(slug);
    const response = NextResponse.redirect(link.url, 303);
    response.headers.set('cache-control', 'no-store');
    return response;
  } catch {
    back.searchParams.set('erro', 'proof');
    return NextResponse.redirect(back, 303);
  }
}
