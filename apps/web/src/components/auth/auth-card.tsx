import { Card } from '@republica/ui';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** Traduções dos formulários de autenticação (componentes do navegador). */
export const AUTH_CLIENT_NAMESPACES = ['auth', 'mfaSetup'];

/** Páginas de conta nunca são indexadas nem guardadas em caches partilhadas. */
export const privateMetadata = (title: string): Metadata => ({
  title,
  robots: { index: false, follow: false },
});

/** Cartão centrado das páginas de autenticação. */
export function AuthCard({
  title,
  intro,
  children,
  footer,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10 desktop:py-16">
      <Card className="flex flex-col gap-5 p-6 desktop:p-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-editorial text-h2 text-fg">{title}</h1>
          {intro && <p className="text-body-sm text-fg-muted">{intro}</p>}
        </header>
        {children}
      </Card>
      {footer && <div className="flex flex-col items-center gap-2 text-center">{footer}</div>}
    </div>
  );
}
