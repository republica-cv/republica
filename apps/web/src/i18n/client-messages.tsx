import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

/**
 * Traduções que os componentes do navegador ('use client') usam em todas as páginas.
 * Só estas vão no HTML: enviar todas (site + painel) pesava ~12× mais e atrasava o
 * telemóvel (análise e hidratação). Os Server Components continuam a ter tudo.
 */
export const GLOBAL_CLIENT_NAMESPACES = ['a11y', 'nav', 'topbar', 'languages', 'states', 'pwa'];

/**
 * Fornece ao navegador só as traduções necessárias: as globais + as da página
 * (ex.: formulários de autenticação). Funciona também com a tradução automática.
 */
export async function ClientMessages({
  namespaces = [],
  children,
}: {
  namespaces?: string[];
  children: ReactNode;
}) {
  const all = (await getMessages()) as Record<string, unknown>;
  const messages = Object.fromEntries(
    [...GLOBAL_CLIENT_NAMESPACES, ...namespaces]
      .filter((key) => key in all)
      .map((key) => [key, all[key]]),
  );
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
