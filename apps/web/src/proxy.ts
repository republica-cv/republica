import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/** Next 16: "proxy" (antes "middleware"). Deteta e aplica o idioma do URL. */
export default createMiddleware(routing);

export const config = {
  // Tudo exceto ficheiros internos, ficheiros com extensão e rotas de metadados.
  matcher: ['/((?!_next|_vercel|api|.*\\..*).*)'],
};
