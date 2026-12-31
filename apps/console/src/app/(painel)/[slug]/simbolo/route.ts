import { slugSchema } from '@republica/validation';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuth } from '@/lib/auth/server';
import { config } from '@/lib/config';

/**
 * O símbolo da organização para a equipa (3B.5d): também antes da verificação, por isso não se
 * usa o endereço público. O painel pede-o à API com a sessão de quem vê e devolve a imagem.
 */
export async function GET(request: NextRequest, { params }: RouteContext<'/[slug]/simbolo'>) {
  const slug = slugSchema.safeParse((await params).slug);
  if (!slug.success) return new NextResponse(null, { status: 404 });
  const token = await (await getAuth()).getAccessToken();
  if (!token) return new NextResponse(null, { status: 404 });
  const version = request.nextUrl.searchParams.get('v');
  const url = `${config.apiUrl}/api/v1/console/organizations/${slug.data}/symbol${
    version ? `?v=${encodeURIComponent(version)}` : ''
  }`;
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (!res?.ok) return new NextResponse(null, { status: 404 });
  return new NextResponse(await res.arrayBuffer(), {
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
      'cache-control': res.headers.get('cache-control') ?? 'private, max-age=300',
      'x-content-type-options': 'nosniff',
    },
  });
}
