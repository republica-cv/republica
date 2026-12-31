import { documentFileUrl } from '@republica/api-client';
import { slugSchema } from '@republica/validation';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuth } from '@/lib/auth/server';
import { config } from '@/lib/config';

/**
 * Descarregar o PDF de um documento interno (3B.8d): o site pede à API, com a sessão de quem
 * pede, a ligação temporária e redireciona para ela. Sem acesso (sem sessão, ou sem a filiação
 * certa), volta à página do documento. Os públicos descarregam-se diretamente da API.
 */
export async function GET(
  request: NextRequest,
  {
    params,
  }: RouteContext<'/[locale]/organizacoes/[slug]/documentos/[documento]/versoes/[versao]/ficheiro'>,
) {
  const { slug, documento, versao } = await params;
  const org = slugSchema.safeParse(slug);
  const doc = slugSchema.safeParse(documento);
  const home = new URL('/', request.nextUrl.origin);
  if (!org.success || !doc.success) return NextResponse.redirect(home, 303);
  const back = new URL(`/organizacoes/${org.data}/documentos/${doc.data}`, request.nextUrl.origin);
  const version = Number(versao);
  if (!Number.isInteger(version) || version < 1) return NextResponse.redirect(back, 303);

  const token = await (await getAuth()).getAccessToken();
  const res = await fetch(documentFileUrl(config.apiUrl, doc.data, version), {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    redirect: 'manual',
    cache: 'no-store',
  }).catch(() => null);
  const location = res?.status === 302 ? res.headers.get('location') : null;
  if (!location) return NextResponse.redirect(back, 303);
  const response = NextResponse.redirect(location, 303);
  response.headers.set('cache-control', 'no-store');
  return response;
}
