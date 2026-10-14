import { NextResponse, type NextRequest } from 'next/server';
import { getAuth } from '@/lib/auth/server';
import { safeNext } from '@/lib/auth/paths';

/**
 * Regresso das ligações de email (recuperação de password): troca o código por
 * uma sessão (cookies httpOnly) e segue para um caminho interno.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeNext(request.nextUrl.searchParams.get('next'), '/');
  const result = code ? await (await getAuth()).exchangeCode(code) : null;
  const target = result?.ok ? next : '/entrar?link=invalido';
  return NextResponse.redirect(new URL(target, request.nextUrl.origin), { status: 303 });
}
