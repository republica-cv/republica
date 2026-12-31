import { slugSchema } from '@republica/validation';
import { NextResponse, type NextRequest } from 'next/server';
import { authedApi } from '@/lib/auth/server';

/**
 * Descarregar o PDF de uma versão (qualquer estado) a partir do painel da organização: pede à
 * API uma ligação temporária com o token da sessão e redireciona. A API decide o acesso.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<'/[slug]/documentos/[id]/versoes/[versao]/ficheiro'>,
) {
  const { slug, id, versao } = await params;
  const org = slugSchema.safeParse(slug);
  if (!org.success) return NextResponse.redirect(new URL('/', request.nextUrl.origin), 303);
  const version = Number(versao);
  const back = new URL(`/${org.data}/documentos/${encodeURIComponent(id)}`, request.nextUrl.origin);
  if (!Number.isInteger(version) || version < 1) return NextResponse.redirect(back, 303);
  try {
    const link = await (await authedApi()).console.cms(org.data).documents.fileLink(id, version);
    const response = NextResponse.redirect(link.url, 303);
    response.headers.set('cache-control', 'no-store');
    return response;
  } catch {
    back.searchParams.set('erro', 'notFound');
    return NextResponse.redirect(back, 303);
  }
}
